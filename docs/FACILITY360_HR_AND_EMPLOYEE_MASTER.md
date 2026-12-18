# FACILITY360 — HR and Employee Master

- **Models**: `Employee`, `JobPosition`, `EmployeeDocument`, `EmployeeSkill`, `EmployeeTraining`, `EmployeePerformanceReview`.
- **Reporting Hierarchy**: `Employee.managerId` self-relation with circular hierarchy prevention (`CIRCULAR_MANAGER`).
- **Sensitive Data**: Documents and performance reviews are restricted to `WORKFORCE_MANAGE` / `EMPLOYEE_SALARY_READ` or the employee themselves (`userId === ctx.userId`).
