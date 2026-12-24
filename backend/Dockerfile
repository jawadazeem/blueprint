# ---------- UI BUILD ----------
FROM oven/bun:1.3.14 AS ui-build
WORKDIR /ui
COPY --from=frontend /package.json ./package.json
COPY --from=frontend /bun.lock ./bun.lock
RUN bun install --frozen-lockfile
COPY --from=frontend /index.html ./index.html
COPY --from=frontend /logo.svg ./logo.svg
COPY --from=frontend /tsconfig.json ./tsconfig.json
COPY --from=frontend /src ./src
RUN bun run build

# ---------- JAVA BUILD ----------
FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY src ./src
COPY --from=ui-build /ui/dist/ ./src/main/resources/static/
RUN mvn clean package -DskipTests

# ---------- RUN ----------
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/target/blueprint.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java","-jar","app.jar"]