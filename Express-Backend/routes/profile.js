const express = require('express');
const sql = require('mssql');
const { authenticateToken } = require('./auth');
const router = express.Router();

// GET /api/profile - Get own profile (both roles)
router.get('/', authenticateToken, async (req, res) => {
    try {
        const userEmployeeId = req.user.employeeId;
        const userId = req.user.userId;

        if (!userEmployeeId) {
            return res.status(400).json({
                success: false,
                message: 'User not linked to an employee record'
            });
        }

        const query = `
            SELECT 
                u.UserId,
                u.Username,
                u.CreatedAt,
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
                r.Name as RoleName,
                m.FirstName as ManagerFirstName,
                m.LastName as ManagerLastName,
                m.EmployeeId as ManagerId
            FROM Users u
            INNER JOIN Employees e ON u.EmployeeId = e.EmployeeId
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
            LEFT JOIN UserRoles ur ON u.UserId = ur.UserId
            LEFT JOIN Roles r ON ur.RoleId = r.RoleId
            LEFT JOIN Employees m ON e.ManagerId = m.EmployeeId
            WHERE u.UserId = @userId
        `;

        const request = global.db.request();
        request.input('userId', sql.Int, userId);
        const result = await request.query(query);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Profile not found'
            });
        }

        const profile = result.recordset[0];

        // Calculate years of service
        const hireDate = new Date(profile.HireDate);
        const today = new Date();
        const yearsOfService = Math.floor((today - hireDate) / (365.25 * 24 * 60 * 60 * 1000));
        const monthsOfService = Math.floor(((today - hireDate) % (365.25 * 24 * 60 * 60 * 1000)) / (30.44 * 24 * 60 * 60 * 1000));

        res.json({
            success: true,
            data: {
                user: {
                    userId: profile.UserId,
                    username: profile.Username,
                    createdAt: profile.CreatedAt,
                    role: profile.RoleName
                },
                employee: {
                    employeeId: profile.EmployeeId,
                    firstName: profile.FirstName,
                    lastName: profile.LastName,
                    fullName: `${profile.FirstName} ${profile.LastName}`,
                    email: profile.Email,
                    phone: profile.Phone,
                    dateOfBirth: profile.DateOfBirth,
                    hireDate: profile.HireDate,
                    address: profile.Address,
                    salary: profile.Salary,
                    isActive: profile.IsActive,
                    department: {
                        id: profile.DepartmentId,
                        name: profile.DepartmentName
                    },
                    manager: profile.ManagerId ? {
                        id: profile.ManagerId,
                        name: `${profile.ManagerFirstName} ${profile.ManagerLastName}`
                    } : null,
                    serviceLength: {
                        years: yearsOfService,
                        months: monthsOfService,
                        displayText: yearsOfService > 0 ? 
                            `${yearsOfService} year${yearsOfService > 1 ? 's' : ''} ${monthsOfService > 0 ? `and ${monthsOfService} month${monthsOfService > 1 ? 's' : ''}` : ''}` :
                            `${monthsOfService} month${monthsOfService > 1 ? 's' : ''}`
                    }
                }
            }
        });

    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// PUT /api/profile - Update own profile (both roles)
router.put('/', authenticateToken, async (req, res) => {
    try {
        const userEmployeeId = req.user.employeeId;
        const userRole = req.user.role;

        if (!userEmployeeId) {
            return res.status(400).json({
                success: false,
                message: 'User not linked to an employee record'
            });
        }

        const { phone, address, dateOfBirth } = req.body;

        // Employees can only update limited fields
        // Admins have more flexibility but certain fields should go through proper employee management
        const allowedFields = ['phone', 'address', 'dateOfBirth'];
        
        let updateFields = [];
        const request = global.db.request();
        request.input('employeeId', sql.Int, userEmployeeId);

        if (phone !== undefined) {
            updateFields.push('Phone = @phone');
            request.input('phone', sql.NVarChar, phone);
        }

        if (address !== undefined) {
            updateFields.push('Address = @address');
            request.input('address', sql.NVarChar, address);
        }

        if (dateOfBirth !== undefined) {
            // Validate date format
            if (dateOfBirth && !isValidDate(dateOfBirth)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid date format for dateOfBirth. Use YYYY-MM-DD format.'
                });
            }
            updateFields.push('DateOfBirth = @dateOfBirth');
            request.input('dateOfBirth', sql.Date, dateOfBirth);
        }

        if (updateFields.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No valid fields to update. Allowed fields: phone, address, dateOfBirth'
            });
        }

        // Update employee record
        const updateQuery = `
            UPDATE Employees 
            SET ${updateFields.join(', ')}
            WHERE EmployeeId = @employeeId
        `;

        await request.query(updateQuery);

        res.json({
            success: true,
            message: 'Profile updated successfully',
            data: {
                employeeId: userEmployeeId,
                updatedFields: Object.keys(req.body).filter(key => allowedFields.includes(key))
            }
        });

    } catch (error) {
        console.error('Update profile error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/profile/team - Get team members (for managers)
router.get('/team', authenticateToken, async (req, res) => {
    try {
        const userEmployeeId = req.user.employeeId;

        if (!userEmployeeId) {
            return res.status(400).json({
                success: false,
                message: 'User not linked to an employee record'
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
        request.input('managerId', sql.Int, userEmployeeId);
        const result = await request.query(query);

        // Get manager info
        const managerQuery = `
            SELECT FirstName, LastName FROM Employees WHERE EmployeeId = @managerId
        `;

        const managerRequest = global.db.request();
        managerRequest.input('managerId', sql.Int, userEmployeeId);
        const managerResult = await managerRequest.query(managerQuery);

        const manager = managerResult.recordset[0];

        res.json({
            success: true,
            data: {
                manager: {
                    employeeId: userEmployeeId,
                    name: `${manager.FirstName} ${manager.LastName}`
                },
                teamSize: result.recordset.length,
                teamMembers: result.recordset.map(member => {
                    // Calculate years of service for each team member
                    const hireDate = new Date(member.HireDate);
                    const today = new Date();
                    const yearsOfService = Math.floor((today - hireDate) / (365.25 * 24 * 60 * 60 * 1000));

                    return {
                        employeeId: member.EmployeeId,
                        firstName: member.FirstName,
                        lastName: member.LastName,
                        fullName: `${member.FirstName} ${member.LastName}`,
                        email: member.Email,
                        phone: member.Phone,
                        hireDate: member.HireDate,
                        yearsOfService,
                        salary: member.Salary,
                        isActive: member.IsActive,
                        department: member.DepartmentName
                    };
                })
            }
        });

    } catch (error) {
        console.error('Get team error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/profile/colleagues - Get department colleagues
router.get('/colleagues', authenticateToken, async (req, res) => {
    try {
        const userEmployeeId = req.user.employeeId;

        if (!userEmployeeId) {
            return res.status(400).json({
                success: false,
                message: 'User not linked to an employee record'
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
                d.Name as DepartmentName,
                CASE WHEN e.EmployeeId = (
                    SELECT ManagerId FROM Employees WHERE EmployeeId = @userEmployeeId
                ) THEN 1 ELSE 0 END as IsMyManager,
                CASE WHEN EXISTS (
                    SELECT 1 FROM Employees WHERE ManagerId = e.EmployeeId AND EmployeeId = @userEmployeeId
                ) THEN 1 ELSE 0 END as IsMySubordinate
            FROM Employees e
            INNER JOIN Departments d ON e.DepartmentId = d.DepartmentId
            WHERE e.DepartmentId = (
                SELECT DepartmentId FROM Employees WHERE EmployeeId = @userEmployeeId
            )
            AND e.EmployeeId != @userEmployeeId
            AND e.IsActive = 1
            ORDER BY 
                CASE WHEN e.EmployeeId = (SELECT ManagerId FROM Employees WHERE EmployeeId = @userEmployeeId) THEN 0 ELSE 1 END,
                e.FirstName, e.LastName
        `;

        const request = global.db.request();
        request.input('userEmployeeId', sql.Int, userEmployeeId);
        const result = await request.query(query);

        // Get user's department info
        const deptQuery = `
            SELECT d.Name as DepartmentName, d.DepartmentId
            FROM Employees e
            INNER JOIN Departments d ON e.DepartmentId = d.DepartmentId
            WHERE e.EmployeeId = @userEmployeeId
        `;

        const deptRequest = global.db.request();
        deptRequest.input('userEmployeeId', sql.Int, userEmployeeId);
        const deptResult = await deptRequest.query(deptQuery);

        const department = deptResult.recordset[0];

        res.json({
            success: true,
            data: {
                department: {
                    id: department.DepartmentId,
                    name: department.DepartmentName
                },
                totalColleagues: result.recordset.length,
                colleagues: result.recordset.map(colleague => ({
                    employeeId: colleague.EmployeeId,
                    firstName: colleague.FirstName,
                    lastName: colleague.LastName,
                    fullName: `${colleague.FirstName} ${colleague.LastName}`,
                    email: colleague.Email,
                    phone: colleague.Phone,
                    hireDate: colleague.HireDate,
                    relationship: colleague.IsMyManager ? 'Manager' : 
                                colleague.IsMySubordinate ? 'Direct Report' : 'Colleague'
                }))
            }
        });

    } catch (error) {
        console.error('Get colleagues error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// Utility function to validate date
function isValidDate(dateString) {
    const regex = /^\d{4}-\d{2}-\d{2}$/;
    if (!regex.test(dateString)) return false;
    
    const date = new Date(dateString);
    const timestamp = date.getTime();
    
    if (typeof timestamp !== 'number' || Number.isNaN(timestamp)) return false;
    
    return date.toISOString().startsWith(dateString);
}

module.exports = router;