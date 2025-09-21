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

// GET /api/dashboard/stats - Get dashboard statistics (Admin only)
router.get('/stats', authenticateToken, requireAdmin, async (req, res) => {
    try {
        // Get multiple statistics in parallel
        const queries = {
            totalEmployees: `
                SELECT 
                    COUNT(*) as Total,
                    COUNT(CASE WHEN IsActive = 1 THEN 1 END) as Active,
                    COUNT(CASE WHEN IsActive = 0 THEN 1 END) as Inactive
                FROM Employees
            `,
            totalDepartments: `
                SELECT COUNT(*) as Total
                FROM Departments
            `,
            totalUsers: `
                SELECT 
                    COUNT(*) as Total,
                    COUNT(CASE WHEN IsActive = 1 THEN 1 END) as Active
                FROM Users
            `,
            recentHires: `
                SELECT COUNT(*) as Count
                FROM Employees 
                WHERE HireDate >= DATEADD(month, -1, GETDATE()) 
                AND IsActive = 1
            `,
            salaryStats: `
                SELECT 
                    AVG(Salary) as AverageSalary,
                    MIN(Salary) as MinSalary,
                    MAX(Salary) as MaxSalary,
                    SUM(Salary) as TotalSalary
                FROM Employees 
                WHERE IsActive = 1 AND Salary IS NOT NULL
            `,
            employeesByDepartment: `
                SELECT 
                    d.Name as DepartmentName,
                    COUNT(e.EmployeeId) as EmployeeCount,
                    COUNT(CASE WHEN e.IsActive = 1 THEN 1 END) as ActiveCount
                FROM Departments d
                LEFT JOIN Employees e ON d.DepartmentId = e.DepartmentId
                GROUP BY d.DepartmentId, d.Name
                ORDER BY EmployeeCount DESC
            `
        };

        const results = {};
        
        // Execute all queries in parallel
        const promises = Object.keys(queries).map(async (key) => {
            const request = global.db.request();
            const result = await request.query(queries[key]);
            results[key] = result.recordset;
        });

        await Promise.all(promises);

        // Format the response
        const employeeStats = results.totalEmployees[0];
        const departmentStats = results.totalDepartments[0];
        const userStats = results.totalUsers[0];
        const recentHiresCount = results.recentHires[0].Count;
        const salaryStats = results.salaryStats[0];
        const departmentDistribution = results.employeesByDepartment;

        res.json({
            success: true,
            data: {
                employees: {
                    total: employeeStats.Total,
                    active: employeeStats.Active,
                    inactive: employeeStats.Inactive
                },
                departments: {
                    total: departmentStats.Total
                },
                users: {
                    total: userStats.Total,
                    active: userStats.Active
                },
                recentHires: {
                    lastMonth: recentHiresCount
                },
                salary: {
                    average: salaryStats.AverageSalary ? parseFloat(salaryStats.AverageSalary).toFixed(2) : 0,
                    minimum: salaryStats.MinSalary || 0,
                    maximum: salaryStats.MaxSalary || 0,
                    total: salaryStats.TotalSalary || 0
                },
                departmentDistribution: departmentDistribution.map(dept => ({
                    departmentName: dept.DepartmentName,
                    totalEmployees: dept.EmployeeCount,
                    activeEmployees: dept.ActiveCount
                }))
            }
        });

    } catch (error) {
        console.error('Get dashboard stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/dashboard/my-info - Personal dashboard for employees
router.get('/my-info', authenticateToken, async (req, res) => {
    try {
        const userEmployeeId = req.user.employeeId;
        const userRole = req.user.role;

        if (!userEmployeeId) {
            return res.status(400).json({
                success: false,
                message: 'User not linked to an employee record'
            });
        }

        // Get employee's personal info and team info
        const personalInfoQuery = `
            SELECT 
                e.FirstName,
                e.LastName,
                e.Email,
                e.HireDate,
                e.Salary,
                d.Name as DepartmentName,
                m.FirstName as ManagerFirstName,
                m.LastName as ManagerLastName
            FROM Employees e
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
            LEFT JOIN Employees m ON e.ManagerId = m.EmployeeId
            WHERE e.EmployeeId = @employeeId
        `;

        // Get team members if user is a manager
        const teamMembersQuery = `
            SELECT 
                e.EmployeeId,
                e.FirstName,
                e.LastName,
                e.Email,
                e.HireDate
            FROM Employees e
            WHERE e.ManagerId = @employeeId AND e.IsActive = 1
            ORDER BY e.FirstName, e.LastName
        `;

        // Get department colleagues
        const colleaguesQuery = `
            SELECT TOP 5
                e.FirstName,
                e.LastName,
                e.Email
            FROM Employees e
            WHERE e.DepartmentId = (
                SELECT DepartmentId FROM Employees WHERE EmployeeId = @employeeId
            )
            AND e.EmployeeId != @employeeId 
            AND e.IsActive = 1
            ORDER BY e.FirstName, e.LastName
        `;

        const request = global.db.request();
        request.input('employeeId', sql.Int, userEmployeeId);

        const [personalInfo, teamMembers, colleagues] = await Promise.all([
            request.query(personalInfoQuery),
            request.query(teamMembersQuery),
            request.query(colleaguesQuery)
        ]);

        const employee = personalInfo.recordset[0];

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: 'Employee record not found'
            });
        }

        // Calculate years of service
        const hireDate = new Date(employee.HireDate);
        const today = new Date();
        const yearsOfService = Math.floor((today - hireDate) / (365.25 * 24 * 60 * 60 * 1000));

        res.json({
            success: true,
            data: {
                personalInfo: {
                    firstName: employee.FirstName,
                    lastName: employee.LastName,
                    fullName: `${employee.FirstName} ${employee.LastName}`,
                    email: employee.Email,
                    department: employee.DepartmentName,
                    hireDate: employee.HireDate,
                    yearsOfService: yearsOfService,
                    manager: employee.ManagerFirstName && employee.ManagerLastName ? 
                        `${employee.ManagerFirstName} ${employee.ManagerLastName}` : 'No manager assigned',
                    role: userRole
                },
                teamInfo: {
                    isManager: teamMembers.recordset.length > 0,
                    teamSize: teamMembers.recordset.length,
                    teamMembers: teamMembers.recordset.map(member => ({
                        employeeId: member.EmployeeId,
                        firstName: member.FirstName,
                        lastName: member.LastName,
                        fullName: `${member.FirstName} ${member.LastName}`,
                        email: member.Email,
                        hireDate: member.HireDate
                    }))
                },
                departmentColleagues: colleagues.recordset.map(colleague => ({
                    firstName: colleague.FirstName,
                    lastName: colleague.LastName,
                    fullName: `${colleague.FirstName} ${colleague.LastName}`,
                    email: colleague.Email
                }))
            }
        });

    } catch (error) {
        console.error('Get personal dashboard error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/reports/employees-by-department - Employee distribution report (Admin only)
router.get('/reports/employees-by-department', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const query = `
            SELECT 
                d.DepartmentId,
                d.Name as DepartmentName,
                COUNT(e.EmployeeId) as TotalEmployees,
                COUNT(CASE WHEN e.IsActive = 1 THEN 1 END) as ActiveEmployees,
                COUNT(CASE WHEN e.IsActive = 0 THEN 1 END) as InactiveEmployees,
                AVG(CASE WHEN e.IsActive = 1 AND e.Salary IS NOT NULL THEN e.Salary END) as AverageSalary,
                MIN(CASE WHEN e.IsActive = 1 THEN e.HireDate END) as EarliestHire,
                MAX(CASE WHEN e.IsActive = 1 THEN e.HireDate END) as LatestHire
            FROM Departments d
            LEFT JOIN Employees e ON d.DepartmentId = e.DepartmentId
            GROUP BY d.DepartmentId, d.Name
            ORDER BY TotalEmployees DESC, d.Name
        `;

        const request = global.db.request();
        const result = await request.query(query);

        res.json({
            success: true,
            data: result.recordset.map(dept => ({
                departmentId: dept.DepartmentId,
                departmentName: dept.DepartmentName,
                totalEmployees: dept.TotalEmployees,
                activeEmployees: dept.ActiveEmployees,
                inactiveEmployees: dept.InactiveEmployees,
                averageSalary: dept.AverageSalary ? parseFloat(dept.AverageSalary).toFixed(2) : null,
                earliestHire: dept.EarliestHire,
                latestHire: dept.LatestHire
            }))
        });

    } catch (error) {
        console.error('Get employees by department report error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/reports/salary-summary - Salary statistics report (Admin only)
router.get('/reports/salary-summary', authenticateToken, requireAdmin, async (req, res) => {
    try {
        // Overall salary statistics
        const overallStatsQuery = `
            SELECT 
                COUNT(*) as TotalEmployees,
                AVG(Salary) as AverageSalary,
                MIN(Salary) as MinSalary,
                MAX(Salary) as MaxSalary,
                SUM(Salary) as TotalSalary,
                STDEV(Salary) as StandardDeviation
            FROM Employees 
            WHERE IsActive = 1 AND Salary IS NOT NULL
        `;

        // Salary by department
        const departmentStatsQuery = `
            SELECT 
                d.Name as DepartmentName,
                COUNT(e.EmployeeId) as EmployeeCount,
                AVG(e.Salary) as AverageSalary,
                MIN(e.Salary) as MinSalary,
                MAX(e.Salary) as MaxSalary,
                SUM(e.Salary) as TotalSalary
            FROM Departments d
            INNER JOIN Employees e ON d.DepartmentId = e.DepartmentId
            WHERE e.IsActive = 1 AND e.Salary IS NOT NULL
            GROUP BY d.DepartmentId, d.Name
            ORDER BY AverageSalary DESC
        `;

        // Salary ranges
        const salaryRangesQuery = `
            SELECT 
                CASE 
                    WHEN Salary < 50000 THEN 'Under 50K'
                    WHEN Salary BETWEEN 50000 AND 75000 THEN '50K-75K'
                    WHEN Salary BETWEEN 75001 AND 100000 THEN '75K-100K'
                    WHEN Salary BETWEEN 100001 AND 150000 THEN '100K-150K'
                    ELSE 'Over 150K'
                END as SalaryRange,
                COUNT(*) as EmployeeCount
            FROM Employees 
            WHERE IsActive = 1 AND Salary IS NOT NULL
            GROUP BY 
                CASE 
                    WHEN Salary < 50000 THEN 'Under 50K'
                    WHEN Salary BETWEEN 50000 AND 75000 THEN '50K-75K'
                    WHEN Salary BETWEEN 75001 AND 100000 THEN '75K-100K'
                    WHEN Salary BETWEEN 100001 AND 150000 THEN '100K-150K'
                    ELSE 'Over 150K'
                END
            ORDER BY MIN(Salary)
        `;

        const [overallStats, departmentStats, salaryRanges] = await Promise.all([
            global.db.request().query(overallStatsQuery),
            global.db.request().query(departmentStatsQuery),
            global.db.request().query(salaryRangesQuery)
        ]);

        const overall = overallStats.recordset[0];

        res.json({
            success: true,
            data: {
                overallStatistics: {
                    totalEmployees: overall.TotalEmployees,
                    averageSalary: overall.AverageSalary ? parseFloat(overall.AverageSalary).toFixed(2) : 0,
                    minSalary: overall.MinSalary || 0,
                    maxSalary: overall.MaxSalary || 0,
                    totalSalary: overall.TotalSalary || 0,
                    standardDeviation: overall.StandardDeviation ? parseFloat(overall.StandardDeviation).toFixed(2) : 0
                },
                departmentBreakdown: departmentStats.recordset.map(dept => ({
                    departmentName: dept.DepartmentName,
                    employeeCount: dept.EmployeeCount,
                    averageSalary: parseFloat(dept.AverageSalary).toFixed(2),
                    minSalary: dept.MinSalary,
                    maxSalary: dept.MaxSalary,
                    totalSalary: dept.TotalSalary
                })),
                salaryDistribution: salaryRanges.recordset.map(range => ({
                    range: range.SalaryRange,
                    employeeCount: range.EmployeeCount
                }))
            }
        });

    } catch (error) {
        console.error('Get salary summary error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// GET /api/reports/recent-hires - Recent hires report (Admin only)
router.get('/reports/recent-hires', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { days = 30 } = req.query;

        const query = `
            SELECT 
                e.EmployeeId,
                e.FirstName,
                e.LastName,
                e.Email,
                e.HireDate,
                e.Salary,
                d.Name as DepartmentName,
                m.FirstName as ManagerFirstName,
                m.LastName as ManagerLastName
            FROM Employees e
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
            LEFT JOIN Employees m ON e.ManagerId = m.EmployeeId
            WHERE e.HireDate >= DATEADD(day, -@days, GETDATE())
            AND e.IsActive = 1
            ORDER BY e.HireDate DESC
        `;

        const request = global.db.request();
        request.input('days', sql.Int, parseInt(days));
        const result = await request.query(query);

        res.json({
            success: true,
            data: {
                period: `Last ${days} days`,
                totalNewHires: result.recordset.length,
                employees: result.recordset.map(emp => ({
                    employeeId: emp.EmployeeId,
                    firstName: emp.FirstName,
                    lastName: emp.LastName,
                    fullName: `${emp.FirstName} ${emp.LastName}`,
                    email: emp.Email,
                    hireDate: emp.HireDate,
                    salary: emp.Salary,
                    department: emp.DepartmentName,
                    manager: emp.ManagerFirstName && emp.ManagerLastName ? 
                        `${emp.ManagerFirstName} ${emp.ManagerLastName}` : 'No manager assigned'
                }))
            }
        });

    } catch (error) {
        console.error('Get recent hires error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

module.exports = router;