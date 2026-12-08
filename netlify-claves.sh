#!/bin/bash
# Copia al site de Netlify del hub las claves que necesitan las herramientas. No imprime ningún valor.
#   MARFEEL_EMAIL, MARFEEL_PASSWORD   informe diario: de ~/seo-optimizer/.env.local (cuenta de Compass con rol API)
#   PANEL_USER, PANEL_PASS            acceso a todas las herramientas: solo con --acceso, se piden por teclado
# Uso: ./netlify-claves.sh [--acceso]      Después hay que volver a desplegar: netlify deploy --prod
set -euo pipefail
cd "$(dirname "$0")"

# El CLI de Netlify vive dentro de nvm y puede no estar en el PATH de la terminal: se busca ahí.
if ! command -v netlify >/dev/null 2>&1; then
  for b in "$HOME"/.nvm/versions/node/*/bin/netlify; do [ -x "$b" ] && PATH="$(dirname "$b"):$PATH" && break; done
fi
command -v netlify >/dev/null 2>&1 || { echo "No encuentro el CLI de Netlify (netlify)."; exit 1; }
echo "Cuenta de Netlify: $(netlify status 2>/dev/null | grep -E '^Email:' | awk '{print $2}')"

# leer: sin espacios ni retornos de carro al final (un espacio tras el correo hace que Marfeel rechace el inicio de sesión).
leer() { { grep -E "^$2=" "$1" 2>/dev/null || true; } | tail -1 | cut -d= -f2- | sed -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"; }
poner() { netlify env:set "$1" "$2" --context production --secret --force >/dev/null && echo "  $1: guardada"; }

MARFEEL=~/seo-optimizer/.env.local
echo "Marfeel (de $MARFEEL)"
for k in MARFEEL_EMAIL MARFEEL_PASSWORD; do
  v=$(leer "$MARFEEL" "$k"); [ -n "$v" ] || { echo "  Falta $k en $MARFEEL"; exit 1; }
  poner "$k" "$v"
done

if [ "${1:-}" = "--acceso" ]; then
  echo "Acceso a las herramientas (claves nuevas)"
  read -r -p "  Usuario: " usuario
  read -r -s -p "  Contraseña: " clave; echo
  [ -n "$usuario" ] && [ -n "$clave" ] || { echo "  Faltan usuario o contraseña."; exit 1; }
  poner PANEL_USER "$usuario"
  poner PANEL_PASS "$clave"
fi
echo "Listo. Vuelve a desplegar para que las funciones las vean: netlify deploy --prod"
