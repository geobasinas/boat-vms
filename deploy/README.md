# Running as a systemd service

1. Copy [boat-vms.service](boat-vms.service) to `/etc/systemd/system/boat-vms.service` and replace `<your-user>` with your Linux username (and adjust paths if needed):

   ```bash
   sudo cp deploy/boat-vms.service /etc/systemd/system/boat-vms.service
   sudo sed -i "s/<your-user>/$USER/g" /etc/systemd/system/boat-vms.service
   ```

2. Enable and start the service:

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now boat-vms.service
   ```

3. *(Optional)* Auto-restart on every `git commit` by adding a `.git/hooks/post-commit` hook:

   ```bash
   cat > .git/hooks/post-commit <<'HOOK'
   #!/usr/bin/env bash
   if command -v systemctl >/dev/null 2>&1; then
     sudo -n systemctl restart boat-vms.service 2>/dev/null && echo "[post-commit] Restarted boat-vms.service"
   fi
   HOOK
   chmod +x .git/hooks/post-commit
   ```
