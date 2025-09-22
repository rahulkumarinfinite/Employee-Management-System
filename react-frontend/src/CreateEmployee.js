import { useState } from 'react';
import './App.css';

function AddEmployeeForm() {
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    dateOfBirth: "",
    hireDate: "",
    address: "",
    salary: "",
    departmentId: "",
    managerId: "",
    isActive: true
  });

  const [responseMessage, setResponseMessage] = useState("");

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prevData) => ({
      ...prevData,
      [name]: type === "checkbox" ? checked : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const response = await fetch("http://localhost:3000/AddEmployees", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...formData,
          salary: parseFloat(formData.salary),
          departmentId: parseInt(formData.departmentId),
          managerId: formData.managerId ? parseInt(formData.managerId) : null
        })
      });

      const message = await response.text();
      setResponseMessage(message);
      setFormData({
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        dateOfBirth: "",
        hireDate: "",
        address: "",
        salary: "",
        departmentId: "",
        managerId: "",
        isActive: true
      });
    } catch (error) {
      setResponseMessage("Error submitting form.");
      console.error("Error:", error);
    }
  };

  return (
    <div className="App">
      <h1>Add New Employee</h1>
      <form onSubmit={handleSubmit}>
        FirstName<input type="text" name="firstName" placeholder="First Name" value={formData.firstName} onChange={handleChange} required /><br />
        LastName<input type="text" name="lastName" placeholder="Last Name" value={formData.lastName} onChange={handleChange} required /><br />
        Email<input type="email" name="email" placeholder="Email" value={formData.email} onChange={handleChange} required /><br />
       Phone <input type="text" name="phone" placeholder="Phone" value={formData.phone} onChange={handleChange} /><br />
       DateOfBirth <input type="date" name="dateOfBirth" value={formData.dateOfBirth} onChange={handleChange} /><br />
        HireDate<input type="date" name="hireDate" value={formData.hireDate} onChange={handleChange} required /><br />
        Address<input type="text" name="address" placeholder="Address" value={formData.address} onChange={handleChange} /><br />
        Salary<input type="number" name="salary" placeholder="Salary" value={formData.salary} onChange={handleChange} /><br />
        DepartmentId<input type="number" name="departmentId" placeholder="Department ID" value={formData.departmentId} onChange={handleChange} required /><br />
        MangerId<input type="number" name="managerId" placeholder="Manager ID (optional)" value={formData.managerId} onChange={handleChange} /><br />
        <label>
          <input type="checkbox" name="isActive" checked={formData.isActive} onChange={handleChange} />
          Is Active
        </label><br /><br />

        <button type="submit">Submit</button>
      </form>

      <p>{responseMessage}</p>
    </div>
  );
}

export default AddEmployeeForm;




  
  