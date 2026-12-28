const fs = require('node:fs')
fs.cpSync('src/db/migrations', 'dist/db/migrations', { recursive: true })
