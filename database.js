const { DatabaseSync } = require('node:sqlite');
module.exports = class Database extends DatabaseSync {
  pragma(sql) { return this.exec('PRAGMA ' + sql); }
  transaction(fn) {
    return (...args) => {
      this.exec('BEGIN IMMEDIATE');
      try { const result = fn(...args); this.exec('COMMIT'); return result; }
      catch (error) { this.exec('ROLLBACK'); throw error; }
    };
  }
};
