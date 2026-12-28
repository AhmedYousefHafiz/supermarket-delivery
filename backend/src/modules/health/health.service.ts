export interface HealthStatus {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  timestamp: string;
  checks: { database: 'up' | 'down' };
}

export class HealthService {
  constructor(private readonly isDatabaseUp: () => boolean) {}

  getStatus(): HealthStatus {
    const database = this.isDatabaseUp() ? 'up' : 'down';
    return {
      status: database === 'up' ? 'ok' : 'degraded',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      checks: { database },
    };
  }
}
