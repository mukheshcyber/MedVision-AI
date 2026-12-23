# Deploy the API and React frontend on a GCP VM

The Compose file in `Backend_Python` now starts PostgreSQL, the API, and the
React frontend. The frontend is served on port 80; its Nginx config forwards
`/api/*` requests to the API container. The API's port 8000 remains bound to
localhost on the VM.

## On the VM

From the repository root, pull the updated files and start the stack:

```sh
git pull
cd Backend_Python
docker compose up -d --build
docker compose ps
```

Ensure `Backend_Python/.env` exists on the VM and contains the database
credentials and API keys needed by the backend. Keep that file private and do
not commit it.

## Allow web traffic

In the GCP VPC firewall, allow inbound TCP port 80 to this VM (ideally using a
network tag assigned only to this VM). Then visit `http://VM_EXTERNAL_IP/`.
The API health check is available at `http://VM_EXTERNAL_IP/api/health`.

For HTTPS and a domain name, put a TLS reverse proxy or load balancer in front
of port 80 and point the domain to the VM. No frontend API URL change is needed
when frontend and API share this origin.

## Updating later

```sh
cd /path/to/MedVision-AI
git pull
cd Backend_Python
docker compose up -d --build
```
