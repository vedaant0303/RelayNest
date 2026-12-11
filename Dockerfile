# Stage 1: Build React TypeScript web frontend
FROM node:22-bookworm-slim AS frontend-builder

WORKDIR /app/apps/desktop/frontend
COPY apps/desktop/frontend/package*.json ./
RUN npm ci
COPY apps/desktop/frontend ./
RUN npm run build

# Stage 2: Build Rust signaling + static web server
FROM rust:bookworm AS builder

WORKDIR /app
COPY . .

RUN rm -f rust-toolchain.toml && cargo build --release -p relaynest-signaling-server --locked

# Stage 3: Minimal runtime image serving both Web UI and WebSocket signaling
FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/relaynest-signaling-server /usr/local/bin/relaynest-signaling-server
COPY --from=frontend-builder /app/apps/desktop/frontend/dist /app/frontend-dist

ENV PORT=8787
ENV RUST_LOG=info
ENV RELAYNEST_WEB_DIST=/app/frontend-dist
EXPOSE 8787

CMD ["relaynest-signaling-server"]
