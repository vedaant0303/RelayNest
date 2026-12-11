# Multi-stage Dockerfile for RelayNest Signaling Server (services/signaling-server)
FROM rust:bookworm AS builder

WORKDIR /app
COPY . .

RUN rm -f rust-toolchain.toml && cargo build --release -p relaynest-signaling-server --locked

FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/relaynest-signaling-server /usr/local/bin/relaynest-signaling-server

ENV PORT=8787
ENV RUST_LOG=info
EXPOSE 8787

CMD ["relaynest-signaling-server"]
