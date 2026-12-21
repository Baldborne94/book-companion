#!/bin/sh
# Ogni ingresso (LAN e Tailscale) ha la propria cache effimera.
# Nessuna modifica alla biblioteca, nessuna credenziale dell'app al lettore PDF.
umask 022
env -i PATH=/usr/bin:/bin python3 -B /opt/riepiloghi.py </dev/null &
