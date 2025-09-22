import logo from './logo.svg';
import { Routes, Route, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import './App.css';

function ViewDepartments() {
    const [department, setDepartments] = useState([]);
   
    useEffect(() => {
      fetch("http://localhost:3000/departments") 
        .then((res) => res.json())
        .then((data) => setDepartments(data))
        .catch((err) => console.error("Error fetching Department:", err));
    }, []);
  return (
    <div className="App">
    <h1>Departments</h1>
    {department.length === 0 ? (
      <p>Loading...</p>
    ) : (
      <table border="1" cellPadding="8" style={{ margin: "auto" }}>
        <thead>
          <tr>
            <th>DepartmentId</th>
            <th>Department Name</th>
            <th>CreatedAt</th>
          </tr>
        </thead>
        <tbody>
          {department.map((dep) => (
            <tr key={dep.DepartmentId}>
              <td>{dep.DepartmentId}</td>
              <td>{dep.Name}</td>
              <td>{dep.CreatedAt}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
  </div>
   );
}


export default ViewDepartments;
