import sqlite3 from 'sqlite3';

/**
 * Database Manager
 * Executes validated SQL securely in a transaction.
 * Runs in Node environment using sqlite3.
 */

export const executeSQLTransaction = (sqlString) => {
  return new Promise((resolve, reject) => {
    // Create an in-memory database for testing
    const db = new sqlite3.Database(':memory:');

    db.serialize(() => {
      db.run('BEGIN TRANSACTION;', (err) => {
         if (err) return reject(err);
      });

      // SQLite exec can run multiple statements separated by semicolon
      db.exec(sqlString, (err) => {
        if (err) {
          // If error, rollback
          db.run('ROLLBACK;', () => {
             reject(new Error(`SQL Execution Failed. Transaction Rolled Back. Reason: ${err.message}`));
          });
        } else {
          db.run('COMMIT;', (commitErr) => {
             if (commitErr) return reject(commitErr);
             resolve({ success: true, message: 'Database populated successfully in-memory.' });
          });
        }
      });
    });
  });
};
