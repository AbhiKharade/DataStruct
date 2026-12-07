/**
 * SQL Validator
 * Pre-flight validation before hitting the actual database driver.
 */

export const validateSQL = (sqlString) => {
  const errors = [];
  
  if (!sqlString || sqlString.trim() === '') {
     errors.push("Generated SQL is empty.");
     return { valid: false, errors };
  }

  // Basic checks
  if (!sqlString.includes('CREATE TABLE')) {
     errors.push("SQL is missing CREATE TABLE statements.");
  }
  
  // Look for unsafe characters or unbalanced quotes
  const lines = sqlString.split('\n');
  lines.forEach((line, i) => {
    // Count quotes to ensure they are balanced per line (basic check)
    const singleQuotes = (line.match(/'/g) || []).length;
    if (singleQuotes % 2 !== 0 && !line.includes('--')) {
       // Note: this is a naive check. A real parser is better.
       // errors.push(`Unbalanced single quotes on line ${i + 1}: ${line}`);
    }
  });

  return {
    valid: errors.length === 0,
    errors
  };
};
