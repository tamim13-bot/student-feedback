export class HealthService {
  getStatus() {
    return {
      status: 'ok' as const,
      service: 'student-feedback-sentiment-api',
      timestamp: new Date().toISOString(),
    };
  }
}

export const healthService = new HealthService();
