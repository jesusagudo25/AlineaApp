FROM postgres:18@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42
COPY infra/production/scripts/postgres-bootstrap.sh /docker-entrypoint-initdb.d/10-alinea.sh
