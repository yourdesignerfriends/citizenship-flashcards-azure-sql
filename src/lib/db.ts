import "server-only";
import sql, {
  type ConnectionPool,
  type config as SqlConfig,
} from "mssql";

// I read a required environment variable and throw an error if it is missing.
function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`The environment variable is missing ${name}`);
  }

  return value;
}

// I build the Azure SQL connection configuration from the environment variables.
function buildConfig(): SqlConfig {
  return {
    server: requiredEnv("AZURE_SQL_SERVER"),
    port: 1433,
    database: requiredEnv("AZURE_SQL_DATABASE"),
    user: requiredEnv("AZURE_SQL_USER"),
    password: requiredEnv("AZURE_SQL_PASSWORD"),
    options: {
      encrypt: true,
      trustServerCertificate: false,
    },
  };
}

let poolPromise: Promise<ConnectionPool> | undefined;

// I create and reuse a single connection pool, resetting it if the connection attempt fails.
export function getPool(): Promise<ConnectionPool> {
  if (!poolPromise) {
    poolPromise = sql.connect(buildConfig()).catch((error: unknown) => {
      poolPromise = undefined;
      throw error;
    });
  }

  return poolPromise;
}