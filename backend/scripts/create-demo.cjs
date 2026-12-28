const { Client } = require('pg')
const client = new Client({ connectionString:'postgres://postgres@127.0.0.1:55463/postgres' })
client.connect().then(() => client.query('CREATE DATABASE barbit_demo_native'))
  .finally(() => client.end())
