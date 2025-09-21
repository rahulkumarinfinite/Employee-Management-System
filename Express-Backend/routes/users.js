const express = require('express');
const sql = require('mssql');
const { authenticateToken } = require('./auth');
const router = express.Router();

// Middleware to check if user is Admin
const requireAdmin = (req, res, next) => {
    if (req.user.role !== 'Admin') {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Admin role required.'
        });
    }
    next();
};

// GET /api/users - Get all users (Admin only)
router.get('/', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { 
            page = 1, 
            limit = 10, 
            isActive, 
            role,
            search
        } = req.query;

        const offset = (page - 1) * limit;
        let whereClause = '1 = 1';
        const request = global.db.request();

        // Add filters
        if (isActive !== undefined) {
            whereClause += ' AND u.IsActive = @isActive';
            request.input('isActive', sql.Bit, isActive === 'true');
        }

        if (role) {
            whereClause += ' AND r.Name = @role';
            request.input('role', sql.NVarChar, role);
        }

        if (search) {
            whereClause += ` AND (u.Username LIKE @search OR e.FirstName LIKE @search OR e.LastName LIKE @search OR e.Email LIKE @search)`;
            request.input('search', sql.NVarChar, `%${search}%`);
        }

        const query = `
            SELECT 
                u.UserId,
                u.Username,
                u.EmployeeId,
                u.IsActive,
                u.CreatedAt,
                e.FirstName,
                e.LastName,
                e.Email,
                d.Name as DepartmentName,
                r.Name as RoleName
            FROM Users u
            LEFT JOIN Employees e ON u.EmployeeId = e.EmployeeId
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
            LEFT JOIN UserRoles ur ON u.UserId = ur.UserId
            LEFT JOIN Roles r ON ur.RoleId = r.RoleId
            WHERE ${whereClause}
            ORDER BY u.CreatedAt DESC
            OFFSET @offset ROWS
            FETCH NEXT @limit ROWS ONLY
        `;

        // Get total count
        const countQuery = `
            SELECT COUNT(*) as TotalCount
            FROM Users u
            LEFT JOIN Employees e ON u.EmployeeId = e.EmployeeId
            LEFT JOIN UserRoles ur ON u.UserId = ur.UserId
            LEFT JOIN Roles r ON ur.RoleId = r.RoleId
            WHERE ${whereClause}
        `;

        request.input('offset', sql.Int, parseInt(offset));
        request.input('limit', sql.Int, parseInt(limit));

        const [result, countResult] = await Promise.all([
            request.query(query),
            request.query(countQuery)
        ]);

        const totalCount = countResult.recordset[0].TotalCount;
        const totalPages = Math.ceil(totalCount / limit);

        res.json({
            success: true,
            data: result.recordset.map(user => ({
                userId: user.UserId,
                username: user.Username,
                employeeId: user.EmployeeId,
                isActive: user.IsActive,
                createdAt: user.CreatedAt,
                role: user.RoleName,
                employee: user.EmployeeId ? {
                    firstName: user.FirstName,
                    lastName: user.LastName,
                    fullName: `${user.FirstName} ${user.LastName}`,
                    email: user.Email,
                    department: user.DepartmentName
                } : null
            })),
            pagination: {
                currentPage: parseInt(page),
                totalPages,
                totalCount,
                limit: parseInt(limit),
                hasNext: page < totalPages,
                hasPrev: page > 1
            }
        });

    } catch (error) {
        console.error('Get users error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/users/:id - Get user by ID (Admin or own account)
router.get('/:id', authenticateToken, async (req, res) => {
    try {
        const userId = parseInt(req.params.id);
        const requestingUserId = req.user.userId;
        const userRole = req.user.role;

        // Check permission: Admin can view any, user can only view own
        if (userRole !== 'Admin' && requestingUserId !== userId) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only view your own account.'
            });
        }

        const query = `
            SELECT 
                u.UserId,
                u.Username,
                u.EmployeeId,
                u.IsActive,
                u.CreatedAt,
                e.FirstName,
                e.LastName,
                e.Email,
                e.Phone,
                e.DateOfBirth,
                e.HireDate,
                e.Address,
                e.Salary,
                d.Name as DepartmentName,
                d.DepartmentId,
                r.Name as RoleName,
                r.RoleId
            FROM Users u
            LEFT JOIN Employees e ON u.EmployeeId = e.EmployeeId
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
            LEFT JOIN UserRoles ur ON u.UserId = ur.UserId
            LEFT JOIN Roles r ON ur.RoleId = r.RoleId
            WHERE u.UserId = @userId
        `;

        const request = global.db.request();
        request.input('userId', sql.Int, userId);
        const result = await request.query(query);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        const user = result.recordset[0];

        res.json({
            success: true,
            data: {
                userId: user.UserId,
                username: user.Username,
                employeeId: user.EmployeeId,
                isActive: user.IsActive,
                createdAt: user.CreatedAt,
                role: {
                    id: user.RoleId,
                    name: user.RoleName
                },
                employee: user.EmployeeId ? {
                    firstName: user.FirstName,
                    lastName: user.LastName,
                    fullName: `${user.FirstName} ${user.LastName}`,
                    email: user.Email,
                    phone: user.Phone,
                    dateOfBirth: user.DateOfBirth,
                    hireDate: user.HireDate,
                    address: user.Address,
                    salary: user.Salary,
                    department: {
                        id: user.DepartmentId,
                        name: user.DepartmentName
                    }
                } : null
            }
        });

    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// POST /api/users - Create new user (Admin only)
router.post('/', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { username, password, employeeId, roleId } = req.body;

        // Validation
        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Username and password are required'
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: 'Password must be at least 6 characters long'
            });
        }

        // Check if username already exists
        const usernameExistsQuery = `SELECT COUNT(*) as Count FROM Users WHERE Username = @username`;
        const usernameRequest = global.db.request();
        usernameRequest.input('username', sql.NVarChar, username);
        const usernameResult = await usernameRequest.query(usernameExistsQuery);

        if (usernameResult.recordset[0].Count > 0) {
            return res.status(400).json({
                success: false,
                message: 'Username already exists'
            });
        }

        // Check if employee exists (if provided)
        if (employeeId) {
            const employeeExistsQuery = `SELECT COUNT(*) as Count FROM Employees WHERE EmployeeId = @employeeId AND IsActive = 1`;
            const employeeRequest = global.db.request();
            employeeRequest.input('employeeId', sql.Int, employeeId);
            const employeeResult = await employeeRequest.query(employeeExistsQuery);

            if (employeeResult.recordset[0].Count === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Employee not found or inactive'
                });
            }

            // Check if employee already has a user account
            const employeeUserExistsQuery = `SELECT COUNT(*) as Count FROM Users WHERE EmployeeId = @employeeId`;
            const employeeUserRequest = global.db.request();
            employeeUserRequest.input('employeeId', sql.Int, employeeId);
            const employeeUserResult = await employeeUserRequest.query(employeeUserExistsQuery);

            if (employeeUserResult.recordset[0].Count > 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Employee already has a user account'
                });
            }
        }

        // Check if role exists
        let finalRoleId = roleId;
        if (!finalRoleId) {
            // Default to Employee role
            const defaultRoleQuery = `SELECT RoleId FROM Roles WHERE Name = 'Employee'`;
            const defaultRoleRequest = global.db.request();
            const defaultRoleResult = await defaultRoleRequest.query(defaultRoleQuery);
            finalRoleId = defaultRoleResult.recordset[0]?.RoleId;
        }

        if (finalRoleId) {
            const roleExistsQuery = `SELECT COUNT(*) as Count FROM Roles WHERE RoleId = @roleId`;
            const roleRequest = global.db.request();
            roleRequest.input('roleId', sql.Int, finalRoleId);
            const roleResult = await roleRequest.query(roleExistsQuery);

            if (roleResult.recordset[0].Count === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid role ID'
                });
            }
        }

        // Create user
        const insertUserQuery = `
            INSERT INTO Users (Username, PasswordHash, EmployeeId)
            OUTPUT INSERTED.UserId, INSERTED.Username, INSERTED.EmployeeId, INSERTED.CreatedAt
            VALUES (@username, @password, @employeeId)
        `;

        const request = global.db.request();
        request.input('username', sql.NVarChar, username);
        request.input('password', sql.NVarChar, password); // In production, hash the password
        request.input('employeeId', sql.Int, employeeId || null);
        
        const result = await request.query(insertUserQuery);
        const newUser = result.recordset[0];

        // Assign role
        if (finalRoleId) {
            const assignRoleQuery = `
                INSERT INTO UserRoles (UserId, RoleId)
                VALUES (@userId, @roleId)
            `;

            const roleRequest = global.db.request();
            roleRequest.input('userId', sql.Int, newUser.UserId);
            roleRequest.input('roleId', sql.Int, finalRoleId);
            await roleRequest.query(assignRoleQuery);
        }

        res.status(201).json({
            success: true,
            message: 'User created successfully',
            data: {
                userId: newUser.UserId,
                username: newUser.Username,
                employeeId: newUser.EmployeeId,
                createdAt: newUser.CreatedAt
            }
        });

    } catch (error) {
        console.error('Create user error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// PUT /api/users/:id - Update user (Admin or own account)
router.put('/:id', authenticateToken, async (req, res) => {
    try {
        const userId = parseInt(req.params.id);
        const requestingUserId = req.user.userId;
        const userRole = req.user.role;

        // Check permission: Admin can update any, user can only update own
        if (userRole !== 'Admin' && requestingUserId !== userId) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only update your own account.'
            });
        }

        const { username } = req.body;

        // Check if user exists
        const existsQuery = `SELECT COUNT(*) as Count FROM Users WHERE UserId = @userId`;
        const existsRequest = global.db.request();
        existsRequest.input('userId', sql.Int, userId);
        const existsResult = await existsRequest.query(existsQuery);

        if (existsResult.recordset[0].Count === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        let updateFields = [];
        const request = global.db.request();
        request.input('userId', sql.Int, userId);

        // Only allow username updates for now
        if (username) {
            // Check if new username already exists
            const usernameExistsQuery = `SELECT COUNT(*) as Count FROM Users WHERE Username = @username AND UserId != @userId`;
            const usernameRequest = global.db.request();
            usernameRequest.input('username', sql.NVarChar, username);
            usernameRequest.input('userId', sql.Int, userId);
            const usernameResult = await usernameRequest.query(usernameExistsQuery);

            if (usernameResult.recordset[0].Count > 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Username already exists'
                });
            }

            updateFields.push('Username = @username');
            request.input('username', sql.NVarChar, username);
        }

        if (updateFields.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No valid fields to update'
            });
        }

        // Update user
        const updateQuery = `
            UPDATE Users 
            SET ${updateFields.join(', ')}
            WHERE UserId = @userId
        `;

        await request.query(updateQuery);

        res.json({
            success: true,
            message: 'User updated successfully',
            data: {
                userId,
                ...(username && { username })
            }
        });

    } catch (error) {
        console.error('Update user error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// PUT /api/users/:id/activate - Activate/deactivate user (Admin only)
router.put('/:id/activate', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const userId = parseInt(req.params.id);
        const { isActive } = req.body;

        if (typeof isActive !== 'boolean') {
            return res.status(400).json({
                success: false,
                message: 'isActive field is required and must be boolean'
            });
        }

        // Check if user exists
        const existsQuery = `SELECT COUNT(*) as Count FROM Users WHERE UserId = @userId`;
        const existsRequest = global.db.request();
        existsRequest.input('userId', sql.Int, userId);
        const existsResult = await existsRequest.query(existsQuery);

        if (existsResult.recordset[0].Count === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Prevent admin from deactivating themselves
        if (req.user.userId === userId && !isActive) {
            return res.status(400).json({
                success: false,
                message: 'You cannot deactivate your own account'
            });
        }

        // Update user status
        const updateQuery = `
            UPDATE Users 
            SET IsActive = @isActive
            WHERE UserId = @userId
        `;

        const request = global.db.request();
        request.input('userId', sql.Int, userId);
        request.input('isActive', sql.Bit, isActive);
        await request.query(updateQuery);

        res.json({
            success: true,
            message: `User ${isActive ? 'activated' : 'deactivated'} successfully`,
            data: {
                userId,
                isActive
            }
        });

    } catch (error) {
        console.error('Toggle user status error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// PUT /api/users/:id/role - Change user role (Admin only)
router.put('/:id/role', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const userId = parseInt(req.params.id);
        const { roleId } = req.body;

        if (!roleId) {
            return res.status(400).json({
                success: false,
                message: 'Role ID is required'
            });
        }

        // Check if user exists
        const existsQuery = `SELECT COUNT(*) as Count FROM Users WHERE UserId = @userId`;
        const existsRequest = global.db.request();
        existsRequest.input('userId', sql.Int, userId);
        const existsResult = await existsRequest.query(existsQuery);

        if (existsResult.recordset[0].Count === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Check if role exists
        const roleExistsQuery = `SELECT Name FROM Roles WHERE RoleId = @roleId`;
        const roleRequest = global.db.request();
        roleRequest.input('roleId', sql.Int, roleId);
        const roleResult = await roleRequest.query(roleExistsQuery);

        if (roleResult.recordset.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid role ID'
            });
        }

        const roleName = roleResult.recordset[0].Name;

        // Remove existing role assignment
        const deleteOldRoleQuery = `DELETE FROM UserRoles WHERE UserId = @userId`;
        const deleteRequest = global.db.request();
        deleteRequest.input('userId', sql.Int, userId);
        await deleteRequest.query(deleteOldRoleQuery);

        // Assign new role
        const assignNewRoleQuery = `
            INSERT INTO UserRoles (UserId, RoleId)
            VALUES (@userId, @roleId)
        `;

        const assignRequest = global.db.request();
        assignRequest.input('userId', sql.Int, userId);
        assignRequest.input('roleId', sql.Int, roleId);
        await assignRequest.query(assignNewRoleQuery);

        res.json({
            success: true,
            message: 'User role updated successfully',
            data: {
                userId,
                roleId,
                roleName
            }
        });

    } catch (error) {
        console.error('Update user role error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

module.exports = router;