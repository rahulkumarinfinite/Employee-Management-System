// db.js
const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '', // XAMPP default is empty
    database: process.env.DB_NAME || 'employee_mgmt',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// export the pool directly
module.exports = pool;
