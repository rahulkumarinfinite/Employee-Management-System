openapi: 3.0.0
info:
  title: Employee Management System API
  description: Complete API for managing employees, departments, users, and dashboard analytics
  version: 1.0.0
  contact:
    name: Development Team
    email: support@company.com

servers:
  - url: http://localhost:3000/api
    description: Development server

security:
  - BearerAuth: []

components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT

  schemas:
    Employee:
      type: object
      properties:
        employeeId:
          type: integer
        firstName:
          type: string
        lastName:
          type: string
        email:
          type: string
          format: email
        phone:
          type: string
        dateOfBirth:
          type: string
          format: date
        hireDate:
          type: string
          format: date
        address:
          type: string
        salary:
          type: number
          format: decimal
        isActive:
          type: boolean
        department:
          $ref: '#/components/schemas/Department'
        manager:
          $ref: '#/components/schemas/Manager'

    Department:
      type: object
      properties:
        departmentId:
          type: integer
        name:
          type: string
        createdAt:
          type: string
          format: date-time

    User:
      type: object
      properties:
        userId:
          type: integer
        username:
          type: string
        employeeId:
          type: integer
        isActive:
          type: boolean
        role:
          type: string
          enum: [Admin, Employee]

    LoginRequest:
      type: object
      required:
        - username
        - password
      properties:
        username:
          type: string
        password:
          type: string

    LoginResponse:
      type: object
      properties:
        success:
          type: boolean
        message:
          type: string
        data:
          type: object
          properties:
            token:
              type: string
            user:
              $ref: '#/components/schemas/User'

    ErrorResponse:
      type: object
      properties:
        success:
          type: boolean
          example: false
        message:
          type: string

paths:
  /auth/login:
    post:
      tags:
        - Authentication
      summary: User login
      description: Authenticate user and return JWT token
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/LoginRequest'
      responses:
        '200':
          description: Login successful
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/LoginResponse'
        '401':
          description: Invalid credentials
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/ErrorResponse'

  /auth/me:
    get:
      tags:
        - Authentication
      summary: Get current user profile
      description: Returns the authenticated user's profile information
      responses:
        '200':
          description: User profile retrieved successfully
          content:
            application/json:
              schema:
                type: object
                properties:
                  success:
                    type: boolean
                  data:
                    $ref: '#/components/schemas/User'

  /employees:
    get:
      tags:
        - Employees
      summary: Get all employees
      description: Retrieve paginated list of employees with optional filters
      security:
        - BearerAuth: []
      parameters:
        - name: page
          in: query
          schema:
            type: integer
            default: 1
        - name: limit
          in: query
          schema:
            type: integer
            default: 10
        - name: department
          in: query
          schema:
            type: string
        - name: isActive
          in: query
          schema:
            type: boolean
        - name: search
          in: query
          schema:
            type: string
      responses:
        '200':
          description: Employees retrieved successfully
          content:
            application/json:
              schema:
                type: object
                properties:
                  success:
                    type: boolean
                  data:
                    type: array
                    items:
                      $ref: '#/components/schemas/Employee'
                  pagination:
                    type: object
                    properties:
                      currentPage:
                        type: integer
                      totalPages:
                        type: integer
                      totalCount:
                        type: integer
        '403':
          description: Access denied - Admin role required
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/ErrorResponse'

    post:
      tags:
        - Employees
      summary: Create new employee
      description: Add a new employee to the system
      security:
        - BearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required:
                - firstName
                - lastName
                - email
                - hireDate
                - departmentId
              properties:
                firstName:
                  type: string
                lastName:
                  type: string
                email:
                  type: string
                  format: email
                phone:
                  type: string
                dateOfBirth:
                  type: string
                  format: date
                hireDate:
                  type: string
                  format: date
                address:
                  type: string
                salary:
                  type: number
                departmentId:
                  type: integer
                managerId:
                  type: integer
      responses:
        '201':
          description: Employee created successfully
        '400':
          description: Validation error
        '403':
          description: Access denied - Admin role required

  /employees/{id}:
    get:
      tags:
        - Employees
      summary: Get employee by ID
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: integer
      responses:
        '200':
          description: Employee details
          content:
            application/json:
              schema:
                type: object
                properties:
                  success:
                    type: boolean
                  data:
                    $ref: '#/components/schemas/Employee'
        '404':
          description: Employee not found

  /departments:
    get:
      tags:
        - Departments
      summary: Get all departments
      parameters:
        - name: includeEmployeeCount
          in: query
          schema:
            type: boolean
      responses:
        '200':
          description: List of departments
          content:
            application/json:
              schema:
                type: object
                properties:
                  success:
                    type: boolean
                  data:
                    type: array
                    items:
                      $ref: '#/components/schemas/Department'

tags:
  - name: Authentication
    description: User authentication and authorization
  - name: Employees
    description: Employee management operations
  - name: Departments
    description: Department management operations
  - name: Users
    description: User account management
  - name: Dashboard
    description: Dashboard and reporting features