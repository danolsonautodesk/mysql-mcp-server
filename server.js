#!/usr/bin/env node

import { config } from 'dotenv';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import mysql from 'mysql2/promise';
import { AthenaClient, StartQueryExecutionCommand, GetQueryExecutionCommand, GetQueryResultsCommand } from '@aws-sdk/client-athena';
import { fromEnv } from '@aws-sdk/credential-providers';

// Load environment variables from .env file
config();

class DatabaseMCPServer {
  constructor() {
    this.server = new Server(
      {
        name: 'database-mcp-server',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.mysqlConnection = null;
    this.athenaClient = null;
    this.setupToolHandlers();
    
    // Error handling
    this.server.onerror = (error) => console.error('[MCP Error]', error);
    process.on('SIGINT', async () => {
      if (this.mysqlConnection) {
        await this.mysqlConnection.end();
      }
      await this.server.close();
      process.exit(0);
    });
  }

  async connectToMySQL() {
    if (!this.mysqlConnection) {
      try {
        this.mysqlConnection = await mysql.createConnection({
          host: process.env.MYSQL_HOST || '127.0.0.1',
          port: parseInt(process.env.MYSQL_PORT || '3306'),
          user: process.env.MYSQL_USER || 'root',
          password: process.env.MYSQL_PASSWORD || 'root',
          database: process.env.MYSQL_DATABASE || 's0',
        });
        console.log('[MySQL] Connected to database');
      } catch (error) {
        console.error('[MySQL] Connection failed:', error.message);
        throw error;
      }
    }
    return this.mysqlConnection;
  }

  async connectToAthena() {
    if (!this.athenaClient) {
      try {
        this.athenaClient = new AthenaClient({
          region: process.env.AWS_REGION || 'us-east-1',
          credentials: fromEnv(),
        });
        console.log('[Athena] Client initialized');
      } catch (error) {
        console.error('[Athena] Client initialization failed:', error.message);
        throw error;
      }
    }
    return this.athenaClient;
  }

  async executeAthenaQuery(query) {
    const client = await this.connectToAthena();
    
    const workgroup = process.env.ATHENA_WORKGROUP || 'primary';
    const database = process.env.ATHENA_DATABASE || 'default';
    const outputLocation = process.env.ATHENA_OUTPUT_LOCATION;
    
    if (!outputLocation) {
      throw new Error('ATHENA_OUTPUT_LOCATION environment variable is required');
    }

    // Start query execution
    const startCommand = new StartQueryExecutionCommand({
      QueryString: query,
      WorkGroup: workgroup,
      QueryExecutionContext: {
        Database: database,
      },
      ResultConfiguration: {
        OutputLocation: outputLocation,
      },
    });

    const startResult = await client.send(startCommand);
    const queryExecutionId = startResult.QueryExecutionId;

    // Wait for query completion
    let queryStatus = 'RUNNING';
    let attempts = 0;
    const maxAttempts = 60; // 5 minutes max wait time

    while (queryStatus === 'RUNNING' || queryStatus === 'QUEUED') {
      if (attempts >= maxAttempts) {
        throw new Error('Query execution timeout');
      }

      await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
      
      const statusCommand = new GetQueryExecutionCommand({
        QueryExecutionId: queryExecutionId,
      });
      
      const statusResult = await client.send(statusCommand);
      queryStatus = statusResult.QueryExecution?.Status?.State;
      
      if (queryStatus === 'FAILED' || queryStatus === 'CANCELLED') {
        const reason = statusResult.QueryExecution?.Status?.StateChangeReason;
        throw new Error(`Query ${queryStatus.toLowerCase()}: ${reason}`);
      }
      
      attempts++;
    }

    // Get query results
    const resultsCommand = new GetQueryResultsCommand({
      QueryExecutionId: queryExecutionId,
    });

    const resultsResponse = await client.send(resultsCommand);
    const resultSet = resultsResponse.ResultSet;

    if (!resultSet || !resultSet.Rows) {
      return { rows: [], columnInfo: [] };
    }

    const columnInfo = resultSet.ColumnInfos || [];
    const rows = resultSet.Rows || [];

    // Convert Athena results to a more usable format
    const processedRows = rows.slice(1).map(row => { // Skip header row
      const rowData = {};
      row.Data?.forEach((cell, index) => {
        const columnName = columnInfo[index]?.Name || `column_${index}`;
        rowData[columnName] = cell.VarCharValue || null;
      });
      return rowData;
    });

    return {
      rows: processedRows,
      columnInfo: columnInfo.map(col => ({
        name: col.Name,
        type: col.Type,
      })),
      rowCount: processedRows.length,
    };
  }

  setupToolHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          // MySQL tools
          {
            name: 'query_mysql',
            description: 'Execute a MySQL query and return the results',
            inputSchema: {
              type: 'object',
              properties: {
                query: {
                  type: 'string',
                  description: 'The MySQL query to execute',
                },
              },
              required: ['query'],
            },
          },
          {
            name: 'show_tables_mysql',
            description: 'Show all tables in the current MySQL database',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
          {
            name: 'describe_table_mysql',
            description: 'Describe the structure of a MySQL table',
            inputSchema: {
              type: 'object',
              properties: {
                table: {
                  type: 'string',
                  description: 'The name of the MySQL table to describe',
                },
              },
              required: ['table'],
            },
          },
          // Athena tools
          {
            name: 'query_athena',
            description: 'Execute an Athena query and return the results',
            inputSchema: {
              type: 'object',
              properties: {
                query: {
                  type: 'string',
                  description: 'The Athena/SQL query to execute',
                },
              },
              required: ['query'],
            },
          },
          {
            name: 'show_tables_athena',
            description: 'Show all tables in the current Athena database',
            inputSchema: {
              type: 'object',
              properties: {
                database: {
                  type: 'string',
                  description: 'The Athena database name (optional, uses ATHENA_DATABASE env var if not provided)',
                },
              },
            },
          },
          {
            name: 'describe_table_athena',
            description: 'Describe the structure of an Athena table',
            inputSchema: {
              type: 'object',
              properties: {
                table: {
                  type: 'string',
                  description: 'The name of the Athena table to describe',
                },
                database: {
                  type: 'string',
                  description: 'The Athena database name (optional, uses ATHENA_DATABASE env var if not provided)',
                },
              },
              required: ['table'],
            },
          },
          // Legacy tools for backward compatibility
          {
            name: 'show_tables',
            description: 'Show all tables in the current MySQL database (legacy - use show_tables_mysql)',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
          {
            name: 'describe_table',
            description: 'Describe the structure of a MySQL table (legacy - use describe_table_mysql)',
            inputSchema: {
              type: 'object',
              properties: {
                table: {
                  type: 'string',
                  description: 'The name of the table to describe',
                },
              },
              required: ['table'],
            },
          },
        ],
      };
    });

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          // MySQL tools
          case 'query_mysql': {
            const connection = await this.connectToMySQL();
            const { query } = args;
            console.log('[MySQL] Executing query:', query);
            
            const [rows, fields] = await connection.execute(query);
            
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    query,
                    rowCount: Array.isArray(rows) ? rows.length : 0,
                    results: rows,
                    fields: fields?.map(f => ({ name: f.name, type: f.type }))
                  }, null, 2),
                },
              ],
            };
          }

          case 'show_tables_mysql':
          case 'show_tables': { // Legacy support
            const connection = await this.connectToMySQL();
            const [rows] = await connection.execute('SHOW TABLES');
            
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    query: 'SHOW TABLES',
                    tables: rows,
                  }, null, 2),
                },
              ],
            };
          }

          case 'describe_table_mysql':
          case 'describe_table': { // Legacy support
            const connection = await this.connectToMySQL();
            const { table } = args;
            const [rows] = await connection.execute(`DESCRIBE \`${table}\``);
            
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    query: `DESCRIBE \`${table}\``,
                    structure: rows,
                  }, null, 2),
                },
              ],
            };
          }

          // Athena tools
          case 'query_athena': {
            const { query } = args;
            console.log('[Athena] Executing query:', query);
            
            const result = await this.executeAthenaQuery(query);
            
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    query,
                    rowCount: result.rowCount,
                    results: result.rows,
                    fields: result.columnInfo
                  }, null, 2),
                },
              ],
            };
          }

          case 'show_tables_athena': {
            const database = args.database || process.env.ATHENA_DATABASE || 'default';
            const query = `SHOW TABLES IN ${database}`;
            console.log('[Athena] Showing tables in database:', database);
            
            const result = await this.executeAthenaQuery(query);
            
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    query,
                    database,
                    tables: result.rows,
                  }, null, 2),
                },
              ],
            };
          }

          case 'describe_table_athena': {
            const { table } = args;
            const database = args.database || process.env.ATHENA_DATABASE || 'default';
            const query = `DESCRIBE ${database}.${table}`;
            console.log('[Athena] Describing table:', `${database}.${table}`);
            
            const result = await this.executeAthenaQuery(query);
            
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    query,
                    table: `${database}.${table}`,
                    structure: result.rows,
                  }, null, 2),
                },
              ],
            };
          }

          default:
            throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error: ${error.message}`,
            },
          ],
          isError: true,
        };
      }
    });
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.log('[MCP] Database MCP server running on stdio');
  }
}

const server = new DatabaseMCPServer();
server.run().catch(console.error);