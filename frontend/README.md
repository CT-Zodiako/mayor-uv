# UV Station Frontend

Angular scaffold for the UV Station dashboard.

## Stack

- Angular standalone components
- Angular Material for UI primitives
- Tailwind CSS for responsive layout and custom dashboard styling
- Apache ECharts / ngx-echarts for charts
- Backend HTTP and WebSocket APIs only

## Setup

```bash
cd frontend
npm install
npm start
```

The UI must not connect directly to HiveMQ or Firebase. Use the NestJS backend API and WebSocket gateway.
