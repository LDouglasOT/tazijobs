// PM2 configuration for TAZIJOBS on a VPS.
// Start/reload with:  pm2 startOrReload ecosystem.config.cjs --update-env
// The API serves the built dashboard from client/dist, so cwd must be ./server
// (index.js resolves ../client/dist and ./uploads relative to the working dir).
module.exports = {
  apps: [
    {
      name: 'tazijobs',
      script: 'dist/index.js',
      cwd: './server',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      max_memory_restart: '500M',
      watch: false,
      env: {
        NODE_ENV: 'production',
        PORT: Number(process.env.PORT) || 4000,
      },
    },
  ],
}