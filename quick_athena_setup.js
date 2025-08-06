#!/usr/bin/env node

import { writeFileSync, existsSync, readFileSync } from 'fs';
import { createInterface } from 'readline';

const rl = createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(prompt) {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

async function quickSetup() {
  console.log('🚀 Quick Athena Setup for Row Count Query');
  console.log('=========================================\n');

  // Read existing .env if it exists
  let existingEnv = '';
  if (existsSync('.env')) {
    existingEnv = readFileSync('.env', 'utf8');
  }

  console.log('I need just a few Athena settings to count rows in acm_policies_07_08:\n');

  // AWS Region
  const region = await question('AWS Region (default: us-east-1): ') || 'us-east-1';

  // Athena Output Location
  console.log('\nAthena needs an S3 bucket to store query results.');
  console.log('Example: s3://my-athena-results/ or s3://my-bucket/athena-results/');
  const outputLocation = await question('Athena Output S3 Location: ');
  
  if (!outputLocation) {
    console.log('❌ S3 output location is required for Athena queries.');
    rl.close();
    return;
  }

  // Athena Database
  const database = await question('Athena Database name (where acm_policies_07_08 is located): ') || 'default';

  // Create minimal .env with just Athena essentials
  let envContent = `# Athena Configuration
AWS_REGION=${region}
ATHENA_OUTPUT_LOCATION=${outputLocation}
ATHENA_DATABASE=${database}
ATHENA_WORKGROUP=primary

`;

  // Add existing MySQL config if present
  if (existingEnv.includes('MYSQL_')) {
    const mysqlLines = existingEnv.split('\n').filter(line => line.includes('MYSQL_'));
    envContent += '# MySQL Configuration\n';
    envContent += mysqlLines.join('\n') + '\n';
  } else {
    envContent += `# MySQL Configuration (defaults)
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=root
MYSQL_DATABASE=s0
`;
  }

  // Write .env file
  writeFileSync('.env', envContent);

  console.log('\n✅ .env file configured!');
  console.log('\nNow testing Athena connection and counting rows...\n');

  rl.close();

  // Import and run the test after setup
  const { spawn } = await import('child_process');
  const testProcess = spawn('node', ['test_athena.js'], { stdio: 'inherit' });
  
  testProcess.on('close', (code) => {
    if (code === 0) {
      console.log('\n🎉 Row count completed successfully!');
    } else {
      console.log('\n❌ There was an issue with the query. Check your AWS credentials and S3 bucket permissions.');
      console.log('\nTroubleshooting:');
      console.log('1. Make sure your AWS credentials are configured (AWS CLI, profile, or environment variables)');
      console.log('2. Verify the S3 bucket exists and you have write permissions');
      console.log('3. Check that the acm_policies_07_08 table exists in the specified database');
    }
  });
}

quickSetup().catch(console.error);