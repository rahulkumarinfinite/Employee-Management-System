import logo from './logo.svg';
import { Routes, Route, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import './App.css';

function ViewEmployee() {
    const [employees, setEmployees] = useState([]);
   
    useEffect(() => {
      fetch("http://localhost:3000/employees") 
        .then((res) => res.json())
        .then((data) => setEmployees(data))
        .catch((err) => console.error("Error fetching employees:", err));
    }, []);
  return (
    <div className="App">
    <h1>Employees</h1>
    {employees.length === 0 ? (
      <p>Loading...</p>
    ) : (
      <table border="1" cellPadding="8" style={{ margin: "auto" }}>
        <thead>
          <tr>
            <th>EmployeeId</th>
            <th>Name</th>
            <th>Email</th>
            <th>Phone</th>
            <th>Salary</th>
            <th>DepartmentId</th>
          </tr>
        </thead>
        <tbody>
          {employees.map((emp) => (
            <tr key={emp.EmployeeId}>
              <td>{emp.EmployeeId}</td>
              <td>{emp.FirstName} {emp.LastName}</td>
              <td>{emp.Email}</td>
              <td>{emp.Phone}</td>
              <td>{emp.Salary}</td>
              <td>{emp.DepartmentId}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
  </div>
   );
}


export default ViewEmployee;
