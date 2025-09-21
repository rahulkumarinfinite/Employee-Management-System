# Employee Management System - API Documentation

## Base URL
```
http://localhost:3000/api
```

## Authentication
All endpoints (except login) require authentication via JWT token in the Authorization header:
```
Authorization: Bearer <jwt_token>
```

## Roles
- **Admin**: Full access to all endpoints
- **Employee**: Limited access to own data and general information

---

## 1. Authentication APIs

### POST /auth/login
**Description**: User login  
**Access**: Public  
**Body**:
```json
{
  "username": "string",
  "password": "string"
}
```
**Response**:
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "jwt_token_here",
    "user": {
      "userId": 1,
      "username": "akhilsingh",
      "employeeId": 1,
      "firstName": "Akhilesh",
      "lastName": "Singh",
      "email": "singhaman1278@gmail.com",
      "role": "Admin"
    }
  }
}
```

### POST /auth/logout
**Description**: User logout  
**Access**: Authenticated users  
**Headers**: `Authorization: Bearer <token>`  
**Response**:
```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

### GET /auth/me
**Description**: Get current user profile  
**Access**: Authenticated users  
**Headers**: `Authorization: Bearer <token>`  
**Response**:
```json
{
  "success": true,
  "data": {
    "userId": 1,
    "username": "akhilsingh",
    "employeeId": 1,
    "firstName": "Akhilesh",
    "lastName": "Singh",
    "email": "singhaman1278@gmail.com",
    "salary": 95000,
    "department": "Engineering",
    "role": "Admin"
  }
}
```

### POST /auth/change-password
**Description**: Change user password  
**Access**: Authenticated users  
**Headers**: `Authorization: Bearer <token>`  
**Body**:
```json
{
  "currentPassword": "string",
  "newPassword": "string"
}
```

---

## 2. Employee Management APIs

### GET /employees
**Description**: Get all employees with pagination and filters  
**Access**: Admin only  
**Query Parameters**:
- `page` (default: 1)
- `limit` (default: 10)
- `department` (filter by department name)
- `isActive` (true/false)
- `search` (search in name/email)
- `sortBy` (FirstName, LastName, Email, HireDate, Salary)
- `sortOrder` (ASC/DESC)

**Response**:
```json
{
  "success": true,
  "data": [
    {
      "employeeId": 1,
      "firstName": "Akhilesh",
      "lastName": "Singh",
      "fullName": "Akhilesh Singh",
      "email": "singhaman1278@gmail.com",
      "phone": "9990227112",
      "salary": 95000,
      "isActive": true,
      "department": {
        "id": 1,
        "name": "Engineering"
      },
      "manager": {
        "id": 2,
        "name": "Manager Name"
      }
    }
  ],
  "pagination": {
    "currentPage": 1,
    "totalPages": 5,
    "totalCount": 50,
    "limit": 10,
    "hasNext": true,
    "hasPrev": false
  }
}
```

### GET /employees/:id
**Description**: Get employee by ID  
**Access**: Admin or own profile  
**Response**: Single employee object with full details

### POST /employees
**Description**: Create new employee  
**Access**: Admin only  
**Body**:
```json
{
  "firstName": "string",
  "lastName": "string",
  "email": "string",
  "phone": "string",
  "dateOfBirth": "YYYY-MM-DD",
  "hireDate": "YYYY-MM-DD",
  "address": "string",
  "salary": 50000,
  "departmentId": 1,
  "managerId": 2
}
```

### PUT /employees/:id
**Description**: Update employee  
**Access**: Admin or own profile (limited fields)  
**Body**: Same as POST (partial updates allowed)

### DELETE /employees/:id
**Description**: Soft delete employee (set IsActive = false)  
**Access**: Admin only

### GET /employees/:id/subordinates
**Description**: Get team members under a manager  
**Access**: Admin or own team

### PUT /employees/:id/activate
**Description**: Activate/deactivate employee  
**Access**: Admin only  
**Body**:
```json
{
  "isActive": true
}
```

### GET /employees/search/query
**Description**: Search employees  
**Access**: Both roles  
**Query Parameters**:
- `q`: Search term (required)
- `limit`: Max results (default: 10)

### GET /employees/managers/list
**Description**: Get list of potential managers  
**Access**: Admin only

---

## 3. Department Management APIs

### GET /departments
**Description**: Get all departments  
**Access**: Both roles  
**Query Parameters**:
- `includeEmployeeCount`: Include employee count (true/false)

**Response**:
```json
{
  "success": true,
  "data": [
    {
      "departmentId": 1,
      "name": "Engineering",
      "createdAt": "2025-01-01T00:00:00.000Z",
      "employeeCount": 15
    }
  ]
}
```

### GET /departments/:id
**Description**: Get department by ID with details  
**Access**: Both roles  
**Response**: Includes recent employees and statistics

### POST /departments
**Description**: Create new department  
**Access**: Admin only  
**Body**:
```json
{
  "name": "string"
}
```

### PUT /departments/:id
**Description**: Update department  
**Access**: Admin only  
**Body**:
```json
{
  "name": "string"
}
```

### DELETE /departments/:id
**Description**: Delete department  
**Access**: Admin only  
**Note**: Cannot delete department with active employees

---

## 4. User Management APIs

### GET /users
**Description**: Get all users with pagination  
**Access**: Admin only  
**Query Parameters**:
- `page`, `limit`, `isActive`, `role`, `search`

### GET /users/:id
**Description**: Get user by ID  
**Access**: Admin or own account

### POST /users
**Description**: Create new user  
**Access**: Admin only  
**Body**:
```json
{
  "username": "string",
  "password": "string",
  "employeeId": 1,
  "roleId": 1
}
```

### PUT /users/:id
**Description**: Update user  
**Access**: Admin or own account  
**Body**:
```json
{
  "username": "string"
}
```

### PUT /users/:id/activate
**Description**: Activate/deactivate user  
**Access**: Admin only  
**Body**:
```json
{
  "isActive": true
}
```

### PUT /users/:id/role
**Description**: Change user role  
**Access**: Admin only  
**Body**:
```json
{
  "roleId": 1
}
```

---

## 5. Dashboard APIs

### GET /dashboard/stats
**Description**: Get dashboard statistics  
**Access**: Admin only  
**Response**:
```json
{
  "success": true,
  "data": {
    "employees": {
      "total": 100,
      "active": 95,
      "inactive": 5
    },
    "departments": {
      "total": 5
    },
    "users": {
      "total": 80,
      "active": 75
    },
    "recentHires": {
      "lastMonth": 8
    },
    "salary": {
      "average": "75000.00",
      "minimum": 40000,
      "maximum": 150000,
      "total": 7500000
    },
    "departmentDistribution": [
      {
        "departmentName": "Engineering",
        "totalEmployees": 40,
        "activeEmployees": 38
      }
    ]
  }
}
```

### GET /dashboard/my-info
**Description**: Personal dashboard for employees  
**Access**: Both roles (employee data)  
**Response**: Personal info, team info, and department colleagues

---

## 6. Reports APIs

### GET /reports/employees-by-department
**Description**: Employee distribution by department  
**Access**: Admin only

### GET /reports/salary-summary
**Description**: Salary statistics and distribution  
**Access**: Admin only

### GET /reports/recent-hires
**Description**: Recently hired employees  
**Access**: Admin only  
**Query Parameters**:
- `days`: Number of days to look back (default: 30)

---

## 7. Profile APIs

### GET /profile
**Description**: Get own complete profile  
**Access**: Both roles  
**Response**: Complete user and employee information with service length

### PUT /profile
**Description**: Update own profile  
**Access**: Both roles  
**Body**:
```json
{
  "phone": "string",
  "address": "string",
  "dateOfBirth": "YYYY-MM-DD"
}
```

### GET /profile/team
**Description**: Get team members (for managers)  
**Access**: Both roles  
**Response**: List of direct reports

### GET /profile/colleagues
**Description**: Get department colleagues  
**Access**: Both roles  
**Response**: List of colleagues with relationship indicators

---

## Error Responses

All endpoints return standardized error responses:

```json
{
  "success": false,
  "message": "Error description"
}
```

### Common HTTP Status Codes:
- `200`: Success
- `201`: Created successfully
- `400`: Bad request / Validation error
- `401`: Unauthorized (missing/invalid token)
- `403`: Forbidden (insufficient permissions)
- `404`: Resource not found
- `500`: Internal server error

---

## Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Environment variables** (`.env`):
   ```env
   PORT=3000
   DB_SERVER=localhost
   DB_NAME=EmployeeManagement
   DB_USER=sa
   DB_PASSWORD=your_password
   JWT_SECRET=your_jwt_secret_key
   JWT_EXPIRES_IN=24h
   ```

3. **File structure**:
   ```
   /routes
     ├── auth.js
     ├── employees.js
     ├── departments.js
     ├── users.js
     ├── dashboard.js
     └── profile.js
   app.js
   package.json
   .env
   ```

4. **Run the server**:
   ```bash
   npm run dev  # Development with nodemon
   npm start    # Production
   ```

## Testing

Use the provided HTML test page or tools like Postman to test the APIs. Start by logging in to get a JWT token, then use that token for subsequent requests.

Default login credentials:
- Username: `akhilsingh`, Password: `akhil` (Admin)
- Username: `rahulkumar`, Password: `rahul` (Employee)