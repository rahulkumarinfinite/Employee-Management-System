const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db'); // import MySQL pool
const router = express.Router();

// Middleware to verify JWT token
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
        return res.status(401).json({
            success: false,
            message: 'Access token is required'
        });
    }

    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({
                success: false,
                message: 'Invalid or expired token'
            });
        }
        req.user = user;
        next();
    });
};

// POST /api/auth/login
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Username and password are required'
            });
        }

        const query = `
            SELECT 
                u.UserId,
                u.Username,
                u.PasswordHash,
                u.EmployeeId,
                u.IsActive,
                e.FirstName,
                e.LastName,
                e.Email,
                r.Name as RoleName
            FROM Users u
            LEFT JOIN Employees e ON u.EmployeeId = e.EmployeeId
            LEFT JOIN UserRoles ur ON u.UserId = ur.UserId
            LEFT JOIN Roles r ON ur.RoleId = r.RoleId
            WHERE u.Username = ? AND u.IsActive = 1
        `;

        const [rows] = await pool.query(query, [username]);

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password'
            });
        }

        const user = rows[0];

        // Compare password (demo: plain text, but bcrypt recommended)
        if (password !== user.PasswordHash) {
            return res.status(401).json({
                success: false,
                message: 'Invalid username or password'
            });
        }

        const tokenPayload = {
            userId: user.UserId,
            username: user.Username,
            employeeId: user.EmployeeId,
            role: user.RoleName,
            firstName: user.FirstName,
            lastName: user.LastName
        };

        const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, {
            expiresIn: process.env.JWT_EXPIRES_IN || '24h'
        });

        res.json({
            success: true,
            message: 'Login successful',
            data: {
                token,
                user: {
                    userId: user.UserId,
                    username: user.Username,
                    employeeId: user.EmployeeId,
                    firstName: user.FirstName,
                    lastName: user.LastName,
                    email: user.Email,
                    role: user.RoleName
                }
            }
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// POST /api/auth/logout
router.post('/logout', authenticateToken, async (req, res) => {
    res.json({
        success: true,
        message: 'Logged out successfully'
    });
});

// GET /api/auth/me
router.get('/me', authenticateToken, async (req, res) => {
    try {
        const query = `
            SELECT 
                u.UserId,
                u.Username,
                u.EmployeeId,
                e.FirstName,
                e.LastName,
                e.Email,
                e.Phone,
                e.DateOfBirth,
                e.HireDate,
                e.Address,
                e.Salary,
                d.Name as DepartmentName,
                r.Name as RoleName,
                m.FirstName as ManagerFirstName,
                m.LastName as ManagerLastName
            FROM Users u
            LEFT JOIN Employees e ON u.EmployeeId = e.EmployeeId
            LEFT JOIN Departments d ON e.DepartmentId = d.DepartmentId
            LEFT JOIN UserRoles ur ON u.UserId = ur.UserId
            LEFT JOIN Roles r ON ur.RoleId = r.RoleId
            LEFT JOIN Employees m ON e.ManagerId = m.EmployeeId
            WHERE u.UserId = ? AND u.IsActive = 1
        `;

        const [rows] = await pool.query(query, [req.user.userId]);

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        const user = rows[0];

        res.json({
            success: true,
            data: {
                userId: user.UserId,
                username: user.Username,
                employeeId: user.EmployeeId,
                firstName: user.FirstName,
                lastName: user.LastName,
                email: user.Email,
                phone: user.Phone,
                dateOfBirth: user.DateOfBirth,
                hireDate: user.HireDate,
                address: user.Address,
                salary: user.Salary,
                department: user.DepartmentName,
                role: user.RoleName,
                manager: user.ManagerFirstName && user.ManagerLastName ?
                    `${user.ManagerFirstName} ${user.ManagerLastName}` : null
            }
        });

    } catch (error) {
        console.error('Get current user error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

// POST /api/auth/change-password
router.post('/change-password', authenticateToken, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const userId = req.user.userId;

        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                success: false,
                message: 'Current password and new password are required'
            });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({
                success: false,
                message: 'New password must be at least 6 characters long'
            });
        }

        const [rows] = await pool.query(
            `SELECT PasswordHash FROM Users WHERE UserId = ?`,
            [userId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        const currentPasswordHash = rows[0].PasswordHash;

        if (currentPassword !== currentPasswordHash) {
            return res.status(400).json({
                success: false,
                message: 'Current password is incorrect'
            });
        }

        await pool.query(
            `UPDATE Users SET PasswordHash = ? WHERE UserId = ?`,
            [newPassword, userId]
        );

        res.json({
            success: true,
            message: 'Password changed successfully'
        });

    } catch (error) {
        console.error('Change password error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

module.exports = {
    authRouter: router,
    authenticateToken
};
