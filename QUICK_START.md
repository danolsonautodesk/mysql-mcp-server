# Quick Start Guide

## 🚀 Setup Environment Variables

Run the interactive setup script to configure your environment:

```bash
node setup_env.js
```

This will create a `.env` file with your AWS and MySQL configuration.

## 📋 Manual Setup (Alternative)

If you prefer to set up manually:

1. Copy the example file:
   ```bash
   cp env.example .env
   ```

2. Edit `.env` and fill in your values:
   ```bash
   nano .env  # or use your preferred editor
   ```

## 🧪 Test Athena Connection

Count rows in your table:
```bash
node test_athena.js
```

## 🏃‍♂️ Start the MCP Server

```bash
npm start
```

## 📊 Available Tools

### MySQL Tools
- `query_mysql` - Execute MySQL queries
- `show_tables_mysql` - List MySQL tables
- `describe_table_mysql` - Describe MySQL table structure

### Athena Tools  
- `query_athena` - Execute Athena queries
- `show_tables_athena` - List Athena tables
- `describe_table_athena` - Describe Athena table structure

### Legacy Tools (MySQL)
- `show_tables` - Legacy MySQL tables list
- `describe_table` - Legacy MySQL table describe

## 🔧 Required Environment Variables

- `AWS_REGION` - Your AWS region
- `ATHENA_OUTPUT_LOCATION` - S3 bucket for Athena results
- `ATHENA_DATABASE` - Your Athena database name
- `AWS_PROFILE` or `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` - AWS credentials