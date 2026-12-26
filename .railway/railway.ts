import { defineRailway, project, service } from "railway/iac";

export default defineRailway(() => {
  const orangeFarmBackend = service("orange-farm-backend", {
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "backend/Dockerfile",
    },
    healthcheck: "/api/health",
    replicas: { "ams": 1 },
  });

  return project("orange-farm-backend", {
    variables: { managed: false },
    resources: [orangeFarmBackend],
  });
});
