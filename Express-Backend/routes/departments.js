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

// GET /api/departments - Get all departments (both roles)
router.get('/', authenticateToken, async (req, res) => {
    try {
        const { includeEmployeeCount = false } = req.query;

        let query = `
            SELECT 
                d.DepartmentId,
                d.Name,
                d.CreatedAt
        `;

        if (includeEmployeeCount === 'true') {
            query += `,
                COUNT(e.EmployeeId) as EmployeeCount
            FROM Departments d
            LEFT JOIN Employees e ON d.DepartmentId = e.DepartmentId AND e.IsActive = 1
            GROUP BY d.DepartmentId, d.Name, d.CreatedAt
            `;
        } else {
            query += `
            FROM Departments d
            `;
        }

        query += `ORDER BY d.Name`;

        const request = global.db.request();
        const result = await request.query(query);

        res.json({
            success: true,
            data: result.recordset.map(dept => ({
                departmentId: dept.DepartmentId,
                name: dept.Name,
                createdAt: dept.CreatedAt,
                ...(includeEmployeeCount === 'true' && { employeeCount: dept.EmployeeCount || 0 })
            }))
        });

    } catch (error) {
        console.error('Get departments error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/departments/:id - Get department by ID with details (both roles)
router.get('/:id', authenticateToken, async (req, res) => {
    try {
        const departmentId = parseInt(req.params.id);

        // Get department details with employee count
        const query = `
            SELECT 
                d.DepartmentId,
                d.Name,
                d.CreatedAt,
                COUNT(e.EmployeeId) as EmployeeCount,
                COUNT(CASE WHEN e.IsActive = 1 THEN 1 END) as ActiveEmployeeCount
            FROM Departments d
            LEFT JOIN Employees e ON d.DepartmentId = e.DepartmentId
            WHERE d.DepartmentId = @departmentId
            GROUP BY d.DepartmentId, d.Name, d.CreatedAt
        `;

        const request = global.db.request();
        request.input('departmentId', sql.Int, departmentId);
        const result = await request.query(query);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Department not found'
            });
        }

        const department = result.recordset[0];

        // Get recent employees in this department
        const employeesQuery = `
            SELECT TOP 5
                e.EmployeeId,
                e.FirstName,
                e.LastName,
                e.Email,
                e.HireDate,
                e.IsActive
            FROM Employees e
            WHERE e.DepartmentId = @departmentId
            ORDER BY e.HireDate DESC
        `;

        const empRequest = global.db.request();
        empRequest.input('departmentId', sql.Int, departmentId);
        const empResult = await empRequest.query(employeesQuery);

        res.json({
            success: true,
            data: {
                departmentId: department.DepartmentId,
                name: department.Name,
                createdAt: department.CreatedAt,
                employeeCount: department.EmployeeCount || 0,
                activeEmployeeCount: department.ActiveEmployeeCount || 0,
                recentEmployees: empResult.recordset.map(emp => ({
                    employeeId: emp.EmployeeId,
                    firstName: emp.FirstName,
                    lastName: emp.LastName,
                    fullName: `${emp.FirstName} ${emp.LastName}`,
                    email: emp.Email,
                    hireDate: emp.HireDate,
                    isActive: emp.IsActive
                }))
            }
        });

    } catch (error) {
        console.error('Get department error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// POST /api/departments - Create new department (Admin only)
router.post('/', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { name } = req.body;

        // Validation
        if (!name || name.trim().length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Department name is required'
            });
        }

        const trimmedName = name.trim();

        // Check if department name already exists
        const existsQuery = `SELECT COUNT(*) as Count FROM Departments WHERE Name = @name`;
        const existsRequest = global.db.request();
        existsRequest.input('name', sql.NVarChar, trimmedName);
        const existsResult = await existsRequest.query(existsQuery);

        if (existsResult.recordset[0].Count > 0) {
            return res.status(400).json({
                success: false,
                message: 'Department name already exists'
            });
        }

        // Create new department
        const insertQuery = `
            INSERT INTO Departments (Name)
            OUTPUT INSERTED.DepartmentId, INSERTED.Name, INSERTED.CreatedAt
            VALUES (@name)
        `;

        const request = global.db.request();
        request.input('name', sql.NVarChar, trimmedName);
        const result = await request.query(insertQuery);

        const newDepartment = result.recordset[0];

        res.status(201).json({
            success: true,
            message: 'Department created successfully',
            data: {
                departmentId: newDepartment.DepartmentId,
                name: newDepartment.Name,
                createdAt: newDepartment.CreatedAt
            }
        });

    } catch (error) {
        console.error('Create department error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// PUT /api/departments/:id - Update department (Admin only)
router.put('/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const departmentId = parseInt(req.params.id);
        const { name } = req.body;

        // Validation
        if (!name || name.trim().length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Department name is required'
            });
        }

        const trimmedName = name.trim();

        // Check if department exists
        const existsQuery = `SELECT COUNT(*) as Count FROM Departments WHERE DepartmentId = @departmentId`;
        const existsRequest = global.db.request();
        existsRequest.input('departmentId', sql.Int, departmentId);
        const existsResult = await existsRequest.query(existsQuery);

        if (existsResult.recordset[0].Count === 0) {
            return res.status(404).json({
                success: false,
                message: 'Department not found'
            });
        }

        // Check if new name already exists (excluding current department)
        const nameExistsQuery = `SELECT COUNT(*) as Count FROM Departments WHERE Name = @name AND DepartmentId != @departmentId`;
        const nameExistsRequest = global.db.request();
        nameExistsRequest.input('name', sql.NVarChar, trimmedName);
        nameExistsRequest.input('departmentId', sql.Int, departmentId);
        const nameExistsResult = await nameExistsRequest.query(nameExistsQuery);

        if (nameExistsResult.recordset[0].Count > 0) {
            return res.status(400).json({
                success: false,
                message: 'Department name already exists'
            });
        }

        // Update department
        const updateQuery = `
            UPDATE Departments 
            SET Name = @name
            WHERE DepartmentId = @departmentId
        `;

        const request = global.db.request();
        request.input('departmentId', sql.Int, departmentId);
        request.input('name', sql.NVarChar, trimmedName);
        await request.query(updateQuery);

        res.json({
            success: true,
            message: 'Department updated successfully',
            data: {
                departmentId,
                name: trimmedName
            }
        });

    } catch (error) {
        console.error('Update department error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// DELETE /api/departments/:id - Delete department (Admin only)
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const departmentId = parseInt(req.params.id);

        // Check if department exists
        const existsQuery = `SELECT COUNT(*) as Count FROM Departments WHERE DepartmentId = @departmentId`;
        const existsRequest = global.db.request();
        existsRequest.input('departmentId', sql.Int, departmentId);
        const existsResult = await existsRequest.query(existsQuery);

        if (existsResult.recordset[0].Count === 0) {
            return res.status(404).json({
                success: false,
                message: 'Department not found'
            });
        }

        // Check if department has active employees
        const hasEmployeesQuery = `SELECT COUNT(*) as Count FROM Employees WHERE DepartmentId = @departmentId AND IsActive = 1`;
        const hasEmployeesRequest = global.db.request();
        hasEmployeesRequest.input('departmentId', sql.Int, departmentId);
        const hasEmployeesResult = await hasEmployeesRequest.query(hasEmployeesQuery);

        if (hasEmployeesResult.recordset[0].Count > 0) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete department with active employees. Please move or deactivate employees first.'
            });
        }

        // Delete department
        const deleteQuery = `DELETE FROM Departments WHERE DepartmentId = @departmentId`;
        const request = global.db.request();
        request.input('departmentId', sql.Int, departmentId);
        await request.query(deleteQuery);

        res.json({
            success: true,
            message: 'Department deleted successfully'
        });

    } catch (error) {
        console.error('Delete department error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

module.exports = router;