# AWS Athena Configuration

To use the Athena functionality in this MCP server, you need to configure the following environment variables:

## Required Environment Variables

### AWS Credentials
Set up your AWS credentials using one of these methods:

1. **Environment Variables:**
   ```bash
   export AWS_ACCESS_KEY_ID=your_access_key
   export AWS_SECRET_ACCESS_KEY=your_secret_key
   ```

2. **AWS Profile:**
   ```bash
   export AWS_PROFILE=your_profile_name
   ```

3. **IAM Role (if running on EC2/Lambda/ECS):** No additional configuration needed

### Athena Configuration
```bash
# Required: AWS Region where your Athena workgroup is located
export AWS_REGION=us-east-1

# Required: S3 location for Athena query results
export ATHENA_OUTPUT_LOCATION=s3://your-athena-results-bucket/path/

# Optional: Athena workgroup (defaults to 'primary')
export ATHENA_WORKGROUP=primary

# Optional: Default database (defaults to 'default')
export ATHENA_DATABASE=your_database_name
```

## Required AWS Permissions

Your AWS credentials need the following IAM permissions:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": [
                "athena:StartQueryExecution",
                "athena:GetQueryExecution",
                "athena:GetQueryResults",
                "athena:GetWorkGroup"
            ],
            "Resource": "*"
        },
        {
            "Effect": "Allow",
            "Action": [
                "s3:GetBucketLocation",
                "s3:GetObject",
                "s3:ListBucket",
                "s3:PutObject"
            ],
            "Resource": [
                "arn:aws:s3:::your-athena-results-bucket",
                "arn:aws:s3:::your-athena-results-bucket/*",
                "arn:aws:s3:::your-data-bucket",
                "arn:aws:s3:::your-data-bucket/*"
            ]
        },
        {
            "Effect": "Allow",
            "Action": [
                "glue:GetDatabase",
                "glue:GetDatabases",
                "glue:GetTable",
                "glue:GetTables",
                "glue:GetPartitions"
            ],
            "Resource": "*"
        }
    ]
}
```

## Available Athena Tools

### 1. `query_athena`
Execute any Athena/SQL query:
```sql
SELECT * FROM your_table LIMIT 10
```

### 2. `show_tables_athena`
Show all tables in a database:
- Uses `ATHENA_DATABASE` environment variable by default
- Can specify different database as parameter

### 3. `describe_table_athena`
Describe the structure of a table:
- Requires table name
- Can specify database as parameter

## Example Usage

1. Set up environment variables:
   ```bash
   export AWS_REGION=us-east-1
   export ATHENA_OUTPUT_LOCATION=s3://my-athena-results/
   export ATHENA_DATABASE=my_database
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Run the server:
   ```bash
   npm start
   ```

## Troubleshooting

- **Connection Issues:** Verify AWS credentials and region
- **Permission Denied:** Check IAM permissions for Athena and S3
- **Query Timeout:** Increase timeout or optimize query
- **S3 Access Denied:** Ensure S3 bucket permissions are correct