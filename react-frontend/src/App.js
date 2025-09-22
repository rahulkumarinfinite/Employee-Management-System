import { Routes, Route, Link } from 'react-router-dom';
import Login from './Login';
import SignUp from './SignUp';
import './App.css';
import CreateEmployee from './CreateEmployee';
import EditEmployee from './EditEmployee';
import ViewEmployee from './ViewEmployee';
import ViewDepartments from './ViewDepartments';



export default function App() {
  return (
    <div style={{ padding: 16 }}>
      <nav style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
      <Link to="/SignUp">SignUp</Link>
      <Link to="/login">Login</Link>
      <Link to="/CreateEmployee">CreateEmployee</Link>
      <Link to="/EditEmployee">EditEmployee</Link>
      <Link to="/ViewEmployee">ViewEmployee</Link>
      <Link to="/ViewDepartments">ViewDepartments</Link>
       
      </nav>

      <Routes>
      
        <Route path="login" element={<Login />} />
        <Route path="SignUp" element={<SignUp />} />
        <Route path="CreateEmployee" element={<CreateEmployee />} />
        <Route path="EditEmployee" element={<EditEmployee />} />
        <Route path="ViewEmployee" element={<ViewEmployee />} />
        <Route path="ViewDepartments" element={<ViewDepartments />} />
        
        {/* 404 fallback */}
        <Route path="*" element={<h2>404 - Not Found</h2>} />
      </Routes>
    </div>
  );
}
