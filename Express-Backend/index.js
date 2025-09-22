const express = require("express");
const sql = require("mssql");
const cors = require("cors");
 
const app = express();
 
app.use(cors({
  origin: "http://localhost:3001"  
}));
 
 
const dbConfig = {
  server: 'ICS-LT-B9CBJ84',
  user: 'sa',
  password: 'Ram@rti123456789',
  database: 'EmployeeDb',
  options: {
    encrypt: false,
    trustServerCertificate: true
  },
  connectionTimeout: 15000
};
 
 
app.get("/employees", async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);
    const result = await pool.request().query("SELECT * FROM Employees");
    res.json(result.recordset);
  } catch (err) {
    console.error("SQL error", err);
    res.status(500).send("Server Error");
  }
});
 
 
app.get("/departments", async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);
    const result = await pool.request().query("SELECT * FROM Departments");
    res.json(result.recordset);
  } catch (err) {
    console.error("SQL error", err);
    res.status(500).send("Server Error");
  }
});





app.post("/AddEmployees", async (req, res) => {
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
      managerId,
      isActive
    } = req.body;

    const pool = await sql.connect(dbConfig);
    await pool.request()
      .input("FirstName", sql.NVarChar(100), firstName)
      .input("LastName", sql.NVarChar(100), lastName)
      .input("Email", sql.NVarChar(255), email)
      .input("Phone", sql.NVarChar(50), phone || null)
      .input("DateOfBirth", sql.Date, dateOfBirth || null)
      .input("HireDate", sql.Date, hireDate)
      .input("Address", sql.NVarChar(255), address || null)
      .input("Salary", sql.Decimal(18, 2), salary || null)
      .input("DepartmentId", sql.Int, departmentId)
      .input("ManagerId", sql.Int, managerId || null)
      .input("IsActive", sql.Bit, isActive ?? 1) 
      .query(`
        INSERT INTO Employees (
          FirstName, LastName, Email, Phone, DateOfBirth,
          HireDate, Address, Salary, DepartmentId, ManagerId, IsActive
        )
        VALUES (
          @FirstName, @LastName, @Email, @Phone, @DateOfBirth,
          @HireDate, @Address, @Salary, @DepartmentId, @ManagerId, @IsActive
        )
      `);

    res.status(201).send("Employee added successfully");
  } catch (err) {
    console.error("SQL error", err);
    res.status(500).send("Server Error");
  }
});

 
 
 
 
app.listen(3000, () => console.log("API running at http://localhost:3000"));
 
 
 
 