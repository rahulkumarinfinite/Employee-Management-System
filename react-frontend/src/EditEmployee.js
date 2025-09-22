import logo from './logo.svg';
import { Routes, Route, Link } from 'react-router-dom';
import './App.css';

function EditEmployee() {
  return (
  
    <div className="signup-container">
    <h2>Edit Employee</h2>
    /update-employee
    {/* Hidden ID */}
    <input type="hidden" name="EmployeeId" defaultValue={123} />
    <input
      type="text"
      name="FirstName"
      placeholder="First Name *"
      defaultValue="Rahul"
      required=""
    />
    <input
      type="text"
      name="LastName"
      placeholder="Last Name *"
      defaultValue="Kumar"
      required=""
    />
    <input
      type="email"
      name="Email"
      placeholder="Email *"
      defaultValue="rahul@example.com"
      required=""
    />
    <input
      type="tel"
      name="Phone"
      placeholder="Phone"
      defaultValue={9876543210}
    />
    <input type="date" name="DateOfBirth" defaultValue="1995-10-15" />
    <input type="date" name="HireDate" defaultValue="2024-07-01" required="" />
    <textarea
      name="Address"
      placeholder="Address"
      defaultValue={"Noida, India"}
    />
  
    <select name="DepartmentId" required="">
      <option value="">-- Select Department --</option>
      <option value={1} selected="">
        Engineering
      </option>
      <option value={2}>HR</option>
      <option value={3}>Finance</option>
    </select>
    <select name="ManagerId">
      <option value="">-- No Manager --</option>
      <option value={1001} selected="">
        Bhaskar Sarkar
      </option>
      <option value={1002}>Asha Singh</option>
    </select>
    <label
      style={{ display: "flex", alignItems: "center", gap: 8, margin: "8px 0" }}
    >
      <input type="checkbox" name="IsActive" defaultChecked="" /> Active
    </label>
    <button type="submit">Update Employee</button>
    <div className="login-link">/employeesBack to Employee List</div>
  </div>


  );
}

export default EditEmployee;