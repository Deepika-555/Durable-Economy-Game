# Git Workflow & Setup Guide

This guide outlines how to configure the Git repository for this project, satisfying the submission requirements.

## 1. Initializing the Repository

Run the following commands in the project root:

```bash
# Initialize a new Git repository
git init

# Add all files (excluding files in .gitignore)
git add .

# Create the initial commit
git commit -m "Initial commit: Skeleton game economy service"
```

## 2. Commit Guidelines

- **Commit Frequency**: Commit after finishing logical chunks of work (e.g., setting up models, implementing idempotency logic, adding tests, removing comments).
- **Meaningful Messages**: Use descriptive, imperative-style commit messages:
  - `feat: implement wallet credit with idempotency`
  - `feat: implement purchase atomic updates and row locks`
  - `test: add concurrency race condition tests`
  - `docs: add DESIGN.md and RESILIENCE.md`
  - `refactor: clean up comments and add .gitignore`

## 3. Remote Repository Submission

1. Create a **public** repository on GitHub, GitLab, or Bitbucket.
2. **Obscure Name**: Choose a name that does **not** directly reveal the name of the company or the task (e.g., `durable-game-node`, `durable-sec-srv`, `wallet-system-sandbox`).
3. Push your code:
   ```bash
   git remote add origin https://github.com/your-username/your-obscure-repo-name.git
   git branch -M main
   git push -u origin main
   ```
4. Email the repository link along with the cover letter response.
