// app.js - Main application file
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const sql = require('mssql');
const { authRouter } = require('./routes/auth');
const employeeRouter = require('./routes/employees');
const departmentRouter = require('./routes/departments');
const userRouter = require('./routes/users');
const dashboardRouter = require('./routes/dashboard');
const profileRouter = require('./routes/profile');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Database configuration
const dbConfig = {
    server: process.env.DB_SERVER || 'localhost',
    database: process.env.DB_NAME || 'EmployeeManagement',
    user: process.env.DB_USER || 'sa',
    password: process.env.DB_PASSWORD || 'your_password',
    options: {
        encrypt: false, // Set to true for Azure
        trustServerCertificate: true
    },
    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
    }
};

// Initialize database connection and make it globally available
let pool;

const initializeDatabase = async () => {
    try {
        pool = await sql.connect(dbConfig);
        console.log('Connected to SQL Server');
        
        // Make the pool globally available
        global.db = pool;
        
    } catch (err) {
        console.error('Database connection error:', err);
        process.exit(1);
    }
};

// Initialize database before starting the server
initializeDatabase();

// Routes
app.use('/api/auth', authRouter);
app.use('/api/employees', employeeRouter);
app.use('/api/departments', departmentRouter);
app.use('/api/users', userRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/profile', profileRouter);

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'OK', message: 'Server is running' });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({
        success: false,
        message: 'Something went wrong!'
    });
});

// Handle 404
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'Route not found'
    });
});

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});

module.exports = app;