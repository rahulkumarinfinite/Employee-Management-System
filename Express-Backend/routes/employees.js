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

// GET /api/employees - Get all employees with filters (Admin only)
router.get('/', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { 
            page = 1, 
            limit = 10, 
            department, 
            isActive, 
            search,
            sortBy = 'FirstName',
            sortOrder = 'ASC'
        } = req.query;

        const offset = (page - 1) * limit;
        let whereClause = '1 = 1';
        const request = global.db.request();

        // Add filters
        if (department) {
            whereClause += ' AND d.Name = @department';
            request.input('department', sql.NVarChar, department);
        }

        if (isActive !== undefined) {
            whereClause += ' AND e.IsActive = @isActive';
            request.input('isActive', sql.Bit, isActive === 'true');
        }

        if (search) {
            whereClause += ` AND (e.FirstName LIKE @search OR e.LastName LIKE @search OR e.Email LIKE @search)`;
            request.input('search', sql.NVarChar, `%${search}%`);
        }

        // Validate sort column to prevent SQL injection
        const allowedSortColumns = ['FirstName', 'LastName', 'Email', 'HireDate', 'Salary'];
        const validSortBy = allowedSortColumns.includes(sortBy) ? sortBy : 'FirstName';
        const validSortOrder = sortOrder.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

        const query = `
            SELECT 
                e.EmployeeId,
                e.FirstName,
                e.LastName,
                e.Email,
                e.Phone,
                e.DateOfBirth,
                e.HireDate,
                e.Address,
                e.Salary,
                e.IsActive,
                d.Name as DepartmentName,
                d.DepartmentId,
                m.FirstName as ManagerFirstName,
                m.LastName as ManagerLastName,
                m.EmployeeId as ManagerId
            FROM Employees e
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
            LEFT JOIN Employees m ON e.ManagerId = m.EmployeeId
            WHERE ${whereClause}
            ORDER BY e.${validSortBy} ${validSortOrder}
            OFFSET @offset ROWS
            FETCH NEXT @limit ROWS ONLY
        `;

        // Get total count for pagination
        const countQuery = `
            SELECT COUNT(*) as TotalCount
            FROM Employees e
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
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
            data: result.recordset.map(emp => ({
                employeeId: emp.EmployeeId,
                firstName: emp.FirstName,
                lastName: emp.LastName,
                fullName: `${emp.FirstName} ${emp.LastName}`,
                email: emp.Email,
                phone: emp.Phone,
                dateOfBirth: emp.DateOfBirth,
                hireDate: emp.HireDate,
                address: emp.Address,
                salary: emp.Salary,
                isActive: emp.IsActive,
                department: {
                    id: emp.DepartmentId,
                    name: emp.DepartmentName
                },
                manager: emp.ManagerId ? {
                    id: emp.ManagerId,
                    name: `${emp.ManagerFirstName} ${emp.ManagerLastName}`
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
        console.error('Get employees error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/employees/:id - Get employee by ID (Admin or own profile)
router.get('/:id', authenticateToken, async (req, res) => {
    try {
        const employeeId = parseInt(req.params.id);
        const userRole = req.user.role;
        const userEmployeeId = req.user.employeeId;

        // Check permission: Admin can view any, Employee can only view own profile
        if (userRole !== 'Admin' && userEmployeeId !== employeeId) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only view your own profile.'
            });
        }

        const query = `
            SELECT 
                e.EmployeeId,
                e.FirstName,
                e.LastName,
                e.Email,
                e.Phone,
                e.DateOfBirth,
                e.HireDate,
                e.Address,
                e.Salary,
                e.IsActive,
                e.CreatedAt,
                d.Name as DepartmentName,
                d.DepartmentId,
                m.FirstName as ManagerFirstName,
                m.LastName as ManagerLastName,
                m.EmployeeId as ManagerId
            FROM Employees e
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
            LEFT JOIN Employees m ON e.ManagerId = m.EmployeeId
            WHERE e.EmployeeId = @employeeId
        `;

        const request = global.db.request();
        request.input('employeeId', sql.Int, employeeId);
        const result = await request.query(query);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Employee not found'
            });
        }

        const employee = result.recordset[0];

        res.json({
            success: true,
            data: {
                employeeId: employee.EmployeeId,
                firstName: employee.FirstName,
                lastName: employee.LastName,
                fullName: `${employee.FirstName} ${employee.LastName}`,
                email: employee.Email,
                phone: employee.Phone,
                dateOfBirth: employee.DateOfBirth,
                hireDate: employee.HireDate,
                address: employee.Address,
                salary: employee.Salary,
                isActive: employee.IsActive,
                createdAt: employee.CreatedAt,
                department: {
                    id: employee.DepartmentId,
                    name: employee.DepartmentName
                },
                manager: employee.ManagerId ? {
                    id: employee.ManagerId,
                    name: `${employee.ManagerFirstName} ${employee.ManagerLastName}`
                } : null
            }
        });

    } catch (error) {
        console.error('Get employee error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// POST /api/employees - Create new employee (Admin only)
router.post('/', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const {
            firstName,
            lastName,
            email,
            phone,
            dateOfBirth,
            hireDate,
            address,
            salary,
            departmentId,
            managerId
        } = req.body;

        // Validation
        if (!firstName || !lastName || !email || !hireDate || !departmentId) {
            return res.status(400).json({
                success: false,
                message: 'Required fields: firstName, lastName, email, hireDate, departmentId'
            });
        }

        // Check if email already exists
        const emailCheckQuery = `SELECT COUNT(*) as Count FROM Employees WHERE Email = @email`;
        const emailCheckRequest = global.db.request();
        emailCheckRequest.input('email', sql.NVarChar, email);
        const emailCheckResult = await emailCheckRequest.query(emailCheckQuery);

        if (emailCheckResult.recordset[0].Count > 0) {
            return res.status(400).json({
                success: false,
                message: 'Email already exists'
            });
        }

        // Check if department exists
        const deptCheckQuery = `SELECT COUNT(*) as Count FROM Departments WHERE DepartmentId = @departmentId`;
        const deptCheckRequest = global.db.request();
        deptCheckRequest.input('departmentId', sql.Int, departmentId);
        const deptCheckResult = await deptCheckRequest.query(deptCheckQuery);

        if (deptCheckResult.recordset[0].Count === 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid department ID'
            });
        }

        // Check if manager exists (if provided)
        if (managerId) {
            const managerCheckQuery = `SELECT COUNT(*) as Count FROM Employees WHERE EmployeeId = @managerId AND IsActive = 1`;
            const managerCheckRequest = global.db.request();
            managerCheckRequest.input('managerId', sql.Int, managerId);
            const managerCheckResult = await managerCheckRequest.query(managerCheckQuery);

            if (managerCheckResult.recordset[0].Count === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid manager ID'
                });
            }
        }

        // Insert new employee
        const insertQuery = `
            INSERT INTO Employees (
                FirstName, LastName, Email, Phone, DateOfBirth, 
                HireDate, Address, Salary, DepartmentId, ManagerId
            )
            OUTPUT INSERTED.EmployeeId
            VALUES (
                @firstName, @lastName, @email, @phone, @dateOfBirth,
                @hireDate, @address, @salary, @departmentId, @managerId
            )
        `;

        const request = global.db.request();
        request.input('firstName', sql.NVarChar, firstName);
        request.input('lastName', sql.NVarChar, lastName);
        request.input('email', sql.NVarChar, email);
        request.input('phone', sql.NVarChar, phone || null);
        request.input('dateOfBirth', sql.Date, dateOfBirth || null);
        request.input('hireDate', sql.Date, hireDate);
        request.input('address', sql.NVarChar, address || null);
        request.input('salary', sql.Decimal(18, 2), salary || null);
        request.input('departmentId', sql.Int, departmentId);
        request.input('managerId', sql.Int, managerId || null);

        const result = await request.query(insertQuery);
        const newEmployeeId = result.recordset[0].EmployeeId;

        res.status(201).json({
            success: true,
            message: 'Employee created successfully',
            data: {
                employeeId: newEmployeeId,
                firstName,
                lastName,
                email,
                phone,
                dateOfBirth,
                hireDate,
                address,
                salary,
                departmentId,
                managerId
            }
        });

    } catch (error) {
        console.error('Create employee error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// PUT /api/employees/:id - Update employee (Admin or own profile)
router.put('/:id', authenticateToken, async (req, res) => {
    try {
        const employeeId = parseInt(req.params.id);
        const userRole = req.user.role;
        const userEmployeeId = req.user.employeeId;

        // Check permission: Admin can update any, Employee can only update own profile
        if (userRole !== 'Admin' && userEmployeeId !== employeeId) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only update your own profile.'
            });
        }

        const {
            firstName,
            lastName,
            email,
            phone,
            dateOfBirth,
            address,
            salary,
            departmentId,
            managerId
        } = req.body;

        // Check if employee exists
        const existsQuery = `SELECT COUNT(*) as Count FROM Employees WHERE EmployeeId = @employeeId`;
        const existsRequest = global.db.request();
        existsRequest.input('employeeId', sql.Int, employeeId);
        const existsResult = await existsRequest.query(existsQuery);

        if (existsResult.recordset[0].Count === 0) {
            return res.status(404).json({
                success: false,
                message: 'Employee not found'
            });
        }

        // For employees (non-admin), restrict what they can update
        let updateFields = [];
        let updateValues = {};

        if (userRole === 'Admin') {
            // Admin can update everything
            if (firstName !== undefined) {
                updateFields.push('FirstName = @firstName');
                updateValues.firstName = firstName;
            }
            if (lastName !== undefined) {
                updateFields.push('LastName = @lastName');
                updateValues.lastName = lastName;
            }
            if (email !== undefined) {
                updateFields.push('Email = @email');
                updateValues.email = email;
            }
            if (phone !== undefined) {
                updateFields.push('Phone = @phone');
                updateValues.phone = phone;
            }
            if (dateOfBirth !== undefined) {
                updateFields.push('DateOfBirth = @dateOfBirth');
                updateValues.dateOfBirth = dateOfBirth;
            }
            if (address !== undefined) {
                updateFields.push('Address = @address');
                updateValues.address = address;
            }
            if (salary !== undefined) {
                updateFields.push('Salary = @salary');
                updateValues.salary = salary;
            }
            if (departmentId !== undefined) {
                updateFields.push('DepartmentId = @departmentId');
                updateValues.departmentId = departmentId;
            }
            if (managerId !== undefined) {
                updateFields.push('ManagerId = @managerId');
                updateValues.managerId = managerId;
            }
        } else {
            // Employee can only update personal contact info
            if (phone !== undefined) {
                updateFields.push('Phone = @phone');
                updateValues.phone = phone;
            }
            if (address !== undefined) {
                updateFields.push('Address = @address');
                updateValues.address = address;
            }
        }

        if (updateFields.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No valid fields to update'
            });
        }

        // Check email uniqueness if email is being updated
        if (email && userRole === 'Admin') {
            const emailCheckQuery = `SELECT COUNT(*) as Count FROM Employees WHERE Email = @email AND EmployeeId != @employeeId`;
            const emailCheckRequest = global.db.request();
            emailCheckRequest.input('email', sql.NVarChar, email);
            emailCheckRequest.input('employeeId', sql.Int, employeeId);
            const emailCheckResult = await emailCheckRequest.query(emailCheckQuery);

            if (emailCheckResult.recordset[0].Count > 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Email already exists'
                });
            }
        }

        // Update employee
        const updateQuery = `
            UPDATE Employees 
            SET ${updateFields.join(', ')}
            WHERE EmployeeId = @employeeId
        `;

        const request = global.db.request();
        request.input('employeeId', sql.Int, employeeId);

        // Add all update values to the request
        Object.keys(updateValues).forEach(key => {
            const value = updateValues[key];
            if (key === 'salary') {
                request.input(key, sql.Decimal(18, 2), value);
            } else if (key === 'dateOfBirth') {
                request.input(key, sql.Date, value);
            } else if (key === 'departmentId' || key === 'managerId') {
                request.input(key, sql.Int, value);
            } else {
                request.input(key, sql.NVarChar, value);
            }
        });

        await request.query(updateQuery);

        res.json({
            success: true,
            message: 'Employee updated successfully',
            data: {
                employeeId,
                ...updateValues
            }
        });

    } catch (error) {
        console.error('Update employee error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// DELETE /api/employees/:id - Soft delete employee (Admin only)
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const employeeId = parseInt(req.params.id);

        // Check if employee exists
        const existsQuery = `SELECT COUNT(*) as Count FROM Employees WHERE EmployeeId = @employeeId`;
        const existsRequest = global.db.request();
        existsRequest.input('employeeId', sql.Int, employeeId);
        const existsResult = await existsRequest.query(existsQuery);

        if (existsResult.recordset[0].Count === 0) {
            return res.status(404).json({
                success: false,
                message: 'Employee not found'
            });
        }

        // Soft delete (set IsActive = 0)
        const deleteQuery = `
            UPDATE Employees 
            SET IsActive = 0
            WHERE EmployeeId = @employeeId
        `;

        const request = global.db.request();
        request.input('employeeId', sql.Int, employeeId);
        await request.query(deleteQuery);

        // Also deactivate associated user account
        const deactivateUserQuery = `
            UPDATE Users 
            SET IsActive = 0
            WHERE EmployeeId = @employeeId
        `;

        const userRequest = global.db.request();
        userRequest.input('employeeId', sql.Int, employeeId);
        await userRequest.query(deactivateUserQuery);

        res.json({
            success: true,
            message: 'Employee deactivated successfully'
        });

    } catch (error) {
        console.error('Delete employee error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/employees/:id/subordinates - Get employees under a manager
router.get('/:id/subordinates', authenticateToken, async (req, res) => {
    try {
        const managerId = parseInt(req.params.id);
        const userRole = req.user.role;
        const userEmployeeId = req.user.employeeId;

        // Check permission: Admin can view any manager's team, managers can view their own team
        if (userRole !== 'Admin' && userEmployeeId !== managerId) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only view your own team.'
            });
        }

        const query = `
            SELECT 
                e.EmployeeId,
                e.FirstName,
                e.LastName,
                e.Email,
                e.Phone,
                e.HireDate,
                e.Salary,
                e.IsActive,
                d.Name as DepartmentName
            FROM Employees e
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
            WHERE e.ManagerId = @managerId AND e.IsActive = 1
            ORDER BY e.FirstName, e.LastName
        `;

        const request = global.db.request();
        request.input('managerId', sql.Int, managerId);
        const result = await request.query(query);

        res.json({
            success: true,
            data: result.recordset.map(emp => ({
                employeeId: emp.EmployeeId,
                firstName: emp.FirstName,
                lastName: emp.LastName,
                fullName: `${emp.FirstName} ${emp.LastName}`,
                email: emp.Email,
                phone: emp.Phone,
                hireDate: emp.HireDate,
                salary: emp.Salary,
                isActive: emp.IsActive,
                department: emp.DepartmentName
            })),
            count: result.recordset.length
        });

    } catch (error) {
        console.error('Get subordinates error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// PUT /api/employees/:id/activate - Toggle employee active status (Admin only)
router.put('/:id/activate', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const employeeId = parseInt(req.params.id);
        const { isActive } = req.body;

        if (typeof isActive !== 'boolean') {
            return res.status(400).json({
                success: false,
                message: 'isActive field is required and must be boolean'
            });
        }

        // Check if employee exists
        const existsQuery = `SELECT COUNT(*) as Count FROM Employees WHERE EmployeeId = @employeeId`;
        const existsRequest = global.db.request();
        existsRequest.input('employeeId', sql.Int, employeeId);
        const existsResult = await existsRequest.query(existsQuery);

        if (existsResult.recordset[0].Count === 0) {
            return res.status(404).json({
                success: false,
                message: 'Employee not found'
            });
        }

        // Update employee status
        const updateQuery = `
            UPDATE Employees 
            SET IsActive = @isActive
            WHERE EmployeeId = @employeeId
        `;

        const request = global.db.request();
        request.input('employeeId', sql.Int, employeeId);
        request.input('isActive', sql.Bit, isActive);
        await request.query(updateQuery);

        // Also update associated user account status
        const updateUserQuery = `
            UPDATE Users 
            SET IsActive = @isActive
            WHERE EmployeeId = @employeeId
        `;

        const userRequest = global.db.request();
        userRequest.input('employeeId', sql.Int, employeeId);
        userRequest.input('isActive', sql.Bit, isActive);
        await userRequest.query(updateUserQuery);

        res.json({
            success: true,
            message: `Employee ${isActive ? 'activated' : 'deactivated'} successfully`,
            data: {
                employeeId,
                isActive
            }
        });

    } catch (error) {
        console.error('Toggle employee status error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/employees/search - Search employees (both roles)
router.get('/search/query', authenticateToken, async (req, res) => {
    try {
        const { q, limit = 10 } = req.query;

        if (!q || q.trim().length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Search query is required'
            });
        }

        const query = `
            SELECT TOP (@limit)
                e.EmployeeId,
                e.FirstName,
                e.LastName,
                e.Email,
                d.Name as DepartmentName
            FROM Employees e
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
            WHERE e.IsActive = 1 AND (
                e.FirstName LIKE @searchTerm OR 
                e.LastName LIKE @searchTerm OR 
                e.Email LIKE @searchTerm
            )
            ORDER BY e.FirstName, e.LastName
        `;

        const request = global.db.request();
        request.input('searchTerm', sql.NVarChar, `%${q}%`);
        request.input('limit', sql.Int, parseInt(limit));
        const result = await request.query(query);

        res.json({
            success: true,
            data: result.recordset.map(emp => ({
                employeeId: emp.EmployeeId,
                firstName: emp.FirstName,
                lastName: emp.LastName,
                fullName: `${emp.FirstName} ${emp.LastName}`,
                email: emp.Email,
                department: emp.DepartmentName
            })),
            searchQuery: q,
            count: result.recordset.length
        });

    } catch (error) {
        console.error('Search employees error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/managers - Get list of potential managers (Admin only)
router.get('/managers/list', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const query = `
            SELECT 
                e.EmployeeId,
                e.FirstName,
                e.LastName,
                e.Email,
                d.Name as DepartmentName
            FROM Employees e
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
            WHERE e.IsActive = 1
            ORDER BY e.FirstName, e.LastName
        `;

        const request = global.db.request();
        const result = await request.query(query);

        res.json({
            success: true,
            data: result.recordset.map(emp => ({
                employeeId: emp.EmployeeId,
                firstName: emp.FirstName,
                lastName: emp.LastName,
                fullName: `${emp.FirstName} ${emp.LastName}`,
                email: emp.Email,
                department: emp.DepartmentName
            }))
        });

    } catch (error) {
        console.error('Get managers error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

module.exports = router;