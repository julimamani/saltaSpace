# OrbiTag: roadmap técnico pendiente

**Objetivo inmediato:** operar un piloto de monitoreo por lote en testnet, sin dinero real. **Segundo objetivo, separado:** evaluar si los datos y los contratos son aptos para decisiones financieras. Aprobar el primero no habilita el segundo.

> **Para el próximo agente:** el estado vigente y el siguiente paso están en [Registro de avance](#registro-de-avance) al final de este documento. Actualizalo al terminar cada tarea.

**Punto de partida (antes de OR-01):** en el árbol de trabajo ya están implementadas la autenticación de operador para escrituras manuales, la restricción de escenarios a la demo local habilitada y la eliminación de escrituras privilegiadas desde el frontend público. Se verificaron 41 pruebas de backend, 13 de frontend y el build SSR. Son cambios locales, no evidencia de un despliegue. El token de operador no es identidad por productor y no controla lo que firma el scheduler.

Los plazos son ventanas de planificación, no compromisos. Empezar en orden de dependencia; adelantar CI y pruebas en paralelo. **P0** bloquea el uso indicado; **P1** reduce un riesgo operativo del piloto; **P2** se activa con demanda medida.

## Semana 1: confianza en cada publicación

| ID | Prioridad y trabajo | Dónde empezar | Criterio de aceptación |
|---|---|---|---|
| OR-01 | **P0 para publicar fuera de la demo.** Verificar procedencia, frescura y suficiencia antes de firmar, en el camino común a operador y scheduler. Definir con agronomía qué fuentes exige cada indicador y qué antigüedad y cobertura toleran. Distinguir fecha de adquisición, fecha de cálculo y hora de publicación. | `backend/app/services/oracle.py::push_lot`, `analysis.py`, `weather.py`, `schemas.py`; detalle de lote. | Con observaciones simuladas, viejas o insuficientes, ni la vía manual ni la automática llaman al firmante. Se conserva la última observación válida **con su fecha**, se registra el intento rechazado y la UI muestra el motivo. Una observación real válida sigue publicándose; la simulación queda confinada a la demo. |
| OR-02 | **P1, corrección pequeña.** Corregir el nombre del campo de radiación y distinguir NDVI cero de dato ausente. Identificar las variables imputadas, sin presentarlas como mediciones. | `backend/app/ml/drought.py::features_from_analysis`, `backend/app/schemas.py`, `backend/tests/test_predict.py`. | Una radiación observada de 13,5 llega al modelo como 13,5 y un NDVI de 0 permanece en 0. Un dato ausente sigue un camino explícito y probado. La predicción sigue identificada como educativa. |
| OR-03 | **P1, control de regresiones.** Versionar CI para FastAPI, Angular y Hardhat; probar sin secretos, scheduler ni RPC públicos. Revisar los cambios locales de acceso y deploy antes de promoverlos. | Nueva configuración de CI; `backend/tests/`, `front/`, `contracts/test/`, `docker-compose.yml`. | Un checkout limpio ejecuta las tres suites y el build SSR. Una regresión de autorización o de OR-01 bloquea la integración. La prueba de contratos usa Hardhat local. |

## Semanas 2–4: piloto privado operable

| ID | Prioridad y trabajo | Dónde empezar | Criterio de aceptación |
|---|---|---|---|
| OR-04 | **P0 antes de abrir la API a Internet.** Acotar el costo de los análisis y del proxy RPC. Validar geometría, área, vértices y período; limitar cuerpo, batch, métodos y rangos RPC. Añadir cuotas y concurrencia por cliente. | `backend/app/schemas.py`, `routers/lots.py`, `routers/rpc.py`, ingreso HTTP. | Una petición fuera de presupuesto se rechaza **antes** de consultar proveedores. Las lecturas viem necesarias para el mercado y el detalle siguen funcionando. Una ráfaga de un cliente no consume toda la cuota del RPC. |
| OR-05 | **P0 antes de usar lotes confidenciales.** Definir qué geometría puede publicarse. Hoy el registro guarda el polígono exacto en cadena. Para lotes privados, conservarlo fuera de cadena y anclar sólo un hash; usar lotes ficticios o explícitamente públicos mientras tanto. | `contracts/contracts/LotFactory.sol`, `front/src/app/pages/producer.ts`, `backend/app/services/chain.py`. | Una prueba del flujo privado confirma que ni calldata, ni eventos, ni almacenamiento público contienen el polígono exacto. El personal autorizado puede recuperar y verificar la geometría. No prometer borrado retroactivo de registros existentes. |
| OR-06 | **P1, historial recuperable.** Versionar esquema con Alembic; identificar registros por red, despliegue y lote; conservar snapshots por `dataHash`. Persistir el estado del trabajo y reconciliar confirmaciones antes de reintentar. | `backend/app/services/store.py`, `services/oracle.py`, `services/chain.py`. | Dos redes con el mismo número de lote no mezclan datos. Un fallo entre confirmación y escritura local permite reconstruir el historial sin volver a publicar. Un informe anterior conserva su evidencia. |
| OR-07 | **P1, despliegue y operación.** Separar configuración y secretos por ambiente; validar `chainId`/despliegue; separar liveness de readiness. Instrumentar edad de la última observación válida, rechazos, latencias y 429. Programar backups consistentes, cifrados y fuera del host. | `backend/app/main.py`, `config.py`, `logging_setup.py`, Dockerfiles, Compose y blueprint de Render. | En staging, un RPC caído no aparece como servicio listo para publicar. Una alerta llega al responsable; se restaura una copia en una instancia vacía y se verifican perfiles, métricas y snapshots. Registrar tiempo de recuperación y pérdida máxima observada. |
| OR-08 | **P1 antes del autoservicio.** Incorporar organizaciones, roles y autorización por lote. Vincular una wallet mediante prueba de posesión si se usa para identificar al productor. Mantener separado el permiso de editar un perfil del permiso de firmar. | `backend/app/deps.py`, `routers/lots.py`, `services/store.py`, registro y detalle en Angular. | Un productor guarda la siembra de su lote, no puede editar el de otro y no obtiene credenciales de operador. Un lector no modifica datos. El alta muestra por separado registro, perfil y estado del análisis. |

**Salida del piloto:** demostrar en staging el recorrido completo «lote permitido → análisis → evidencia → informe», la caída de un proveedor y la recuperación desde backup. Un piloto asistido puede empezar sin autoservicio; no debería empezar con geometrías confidenciales expuestas o con observaciones simuladas presentadas como reales.

## Meses 2–3: escala y separación del firmante

| ID | Trabajo y dependencia | Criterio de aceptación |
|---|---|---|
| OR-09 | **P1 antes de replicar la API.** Después de OR-06, extraer scheduler y firmante a un worker privado; trabajos idempotentes por red/lote/observación/versión. La API pública no recibe la clave. Acotar la caché de análisis y deduplicar peticiones concurrentes. Módulos: `backend/app/main.py`, `services/{oracle,analysis,chain}.py`. | Con dos réplicas de API, una misma observación produce una sola publicación. Reiniciar el worker no duplica transacciones; hay trazabilidad del resultado y del reintento. |
| OR-10 | **P1/P2 según carga.** Medir RPC por pantalla y por lote, tiempo p95, memoria pico y costo. Paginar listados e historial, leer el pool una vez y cargar detalles bajo demanda. Módulos: `services/{chain,store}.py`, `front/src/app/core/lots.service.ts`. | Comparar 10, 100 y 1.000 lotes en un entorno controlado. El costo de la primera página depende del tamaño de página, no del total de lotes; conservar filtros y orden correctos. Acordar y verificar los presupuestos de latencia antes de aumentar tráfico. |
| OR-11 | **P2, sólo con necesidad comprobada.** Backfill por escena disponible, agregados por campaña y almacenamiento de evidencia pesada fuera de la DB. Migrar SQLite a PostgreSQL/PostGIS si hay múltiples escritores o consultas espaciales que lo justifiquen. | Un backfill interrumpido continúa sin duplicados. Una comparación con el dataset de referencia detecta huecos de cobertura. No ofrecer veinte años de observaciones por lote sin verificar disponibilidad histórica de sensores y clima. |

## Antes de cualquier uso financiero

Estas tareas son **P0 para dinero real**, aunque no bloquean un piloto informativo. No fijar fecha de lanzamiento hasta obtener evidencia.

1. **OR-12 · Coherencia económica.** Definir si la tasa es anual o por campaña; alinear simulador, API, textos y contrato. Distinguir pago objetivo, cobertura disponible y pago respaldado. Probar pool vacío, repago parcial y campañas de distinta duración con vectores compartidos. Corregir el texto ambiguo ya en la primera semana si se muestra a terceros. Módulos: `CampaignVault.sol`, `dashboard.ts`, `producer.ts`, `lot-detail.html`.
2. **OR-13 · Condiciones de liquidación.** Sobre OR-01, verificar frescura respecto de la campaña **también en contrato**, no sólo al publicar. Alinear umbrales y redondeos de Python y Solidity, incluidos triggers desactivados. Cierre: pruebas de paridad y rechazo de liquidación con una observación antigua válidamente firmada.
3. **OR-14 · Validación independiente.** Contrastar señales contra estaciones, recorridas, rendimientos y siniestros reales por cultivo/región; cuantificar falsas alertas y riesgo de base. Mantener XGBoost fuera de decisiones económicas mientras sólo se valide con datos sintéticos. Documentar supuestos, límites y población de validación.
4. **OR-15 · Custodia y revisión externa.** Separar administración, compliance y oráculo; ensayar rotación, pausa y recuperación; auditar contratos y flujo de firma. Coordinar en paralelo identidad real, obligaciones de repago y revisión legal. El cierre requiere responsables y resultados documentados, no sólo suites verdes.

## Registro de avance

Actualizado: 2026-12-11. OR-01 a OR-03 están en el commit `6376c17`; la migración a C-Chain, en el commit siguiente sobre `main`. **Nada está desplegado ni pusheado.**

### Estado por tarea

| ID | Estado | Resumen |
|---|---|---|
| Acceso (previo) | Hecho localmente | Escrituras manuales (`PUT /lots/{id}/profile`, `POST /oracle/push/{id}`, `POST /demo/scenario/{id}`) exigen `Authorization: Bearer <OPERATOR_API_TOKEN>`; sin token quedan cerradas (403). Escenarios sólo con `ENABLE_DEMO_SCENARIOS=true` y `CHAIN_NETWORK=localhost`. El frontend ya no publica ni guarda la siembra. Pruebas: `backend/tests/test_write_access.py`. |
| OR-01 | Hecho localmente (umbrales provisionales) | Ver detalle abajo. |
| OR-02 | Hecho | Ver detalle abajo. |
| OR-03 | Implementado, **no ejecutado en GitHub** | `.github/workflows/ci.yml`. Ver detalle abajo. |
| CC-01 · Migración a C-Chain | Hecho en código; **deploy en Fuji pendiente** | Ver detalle abajo. |
| OR-04 a OR-15 | Pendiente | Siguiente recomendado: deploy en Fuji (requiere clave con AVAX de test) y luego OR-04. |

### CC-01 · Migración de la L1 500301 a la C-Chain

- **Motivo:** la L1 no usaba capacidades propias (permisos de red, precompiles, gas propio) y el
  2026-12-11 estaba caída: un único validador con saldo 0 (ACP-77) y el RPC gestionado de AvaCloud
  respondiendo *"Chain … not found or not assigned to any node"*. El roadmap necesita USDC nativo de
  Circle y Chainlink, disponibles en la C-Chain. Detalle y criterios para volver a una L1:
  `docs/deploy-l1.md`.
- **Contratos:** red `avalanche` (43114) en `contracts/hardhat.config.ts` y `npm run deploy:avalanche`.
  `contracts/scripts/payment-token.ts` fija la política del token: USDC de Circle en Fuji por defecto
  (`USE_MOCK_USDC=true` para MockUSDC), sólo USDC de Circle en mainnet y deploy de mainnet bloqueado sin
  `ALLOW_MAINNET_DEPLOY=true`. El deploy verifica código y 6 decimales del token. `seed-demo.ts` se
  niega a correr en mainnet. Pruebas: `contracts/test/PaymentToken.test.ts`. Los contratos no cambiaron.
- **Despliegue L1 archivado:** `contracts/deployments/archive/l1-500301.json` (fuera de la exportación al
  front/backend). Se quitó `backend/app/chain/deployments/l1.json` y la entrada 500301 de
  `front/src/app/web3/generated/deployments.ts`.
- **Front:** `resolveChainId` en `front/src/app/core/config.ts` elige mainnet > Fuji > L1 opcional
  (`window.AGRO_L1`) > local según los deployments exportados; ya no hay `DEFAULT_L1`. Las lecturas en
  la C-Chain van por el proxy `/rpc` del backend (`READ_RPC_URL`); `wallet_addEthereumChain` recibe el
  RPC público. Snowtrace mainnet/testnet; enlace al faucet de USDC de Circle cuando el token no es
  MockUSDC. Pruebas: `front/src/app/core/config.spec.ts`.
- **Backend:** explorer por red (`fuji`, `avalanche`) y el oráculo se niega a firmar si el chainId del
  `RPC_URL` no coincide con el del archivo de deployment (`Chain.push_metrics`). Pruebas:
  `backend/tests/test_chain.py`.
- **Deploy/docs:** `docker-compose.yml` y `render.yaml` apuntan a Fuji (la clave del oráculo pasa a ser
  opcional en compose: sin ella la API es de sólo lectura). Guía `docs/deploy-c-chain.md` (antes
  `deploy-fuji.md`), README, AGENTS y demo actualizados.
- **Pendiente:** ejecutar `npm run deploy:fuji` con una clave con AVAX de test (idealmente deployer,
  oráculo y compliance separados) y commitear `contracts/deployments/fuji.json` más los exportados.
  Hasta entonces el front cae a Hardhat local y el backend en `fuji` responde 503 en lecturas de lotes.
  Con USDC de Circle, `seed:fuji` crea lotes pero no siembra inversiones ni el pool de seguro: cada
  inversor obtiene USDC en https://faucet.circle.com (o desplegar con `USE_MOCK_USDC=true` para demos).
- **Mainnet:** el código lo soporta pero sigue bloqueado por OR-04/05/08/12–15 (correcciones de
  contratos, auditoría, roles en multisig). Como los contratos no son actualizables, hacer un único
  deploy de mainnet con todas las correcciones.

### OR-01 · Control previo a la firma

- `backend/app/services/evidence.py::assess` devuelve los motivos para **no** publicar. `oracle.push_lot` lo llama antes de `chain.push_metrics`, así que aplica igual al operador y al scheduler. Si hay motivos: guarda el rechazo (`Store.add_rejection`, tabla `rejections`), registra un warning y lanza `InsufficientEvidence`. Las rutas manuales responden **409** con `detail.reasons`; el scheduler lo omite sin otro log.
- Reglas: Sentinel-2 y Sentinel-1 deben ser reales salvo en la demo local habilitada; escena óptica ≤ `ORACLE_MAX_OPTICAL_AGE_DAYS` (30) y ≥ `ORACLE_MIN_VALID_PIXELS` (10); radar ≤ `ORACLE_MAX_SAR_AGE_DAYS` (24); último día de clima ≤ `ORACLE_MAX_WEATHER_AGE_DAYS` (3); climatología presente (si falta, la cadena recibía un `1.0` inventado como lluvia vs. normal). **Los valores son defaults operativos, no validados con agronomía.**
- `MetricRecord.observed_at` (columna nueva, migrada con `ALTER TABLE`) guarda la fecha de la escena Sentinel-2 publicada; las filas antiguas quedan en `null`. `GET /lots/{id}/metrics` agrega `latest_rejection` sólo si es posterior a la última métrica publicada.
- UI (`front/src/app/pages/lot-detail.*`): la tarjeta del oráculo muestra la última escena publicada y, si corresponde, «Sin evidencia válida reciente» con los motivos.
- Pruebas: `backend/tests/test_evidence.py` (fuentes simuladas, datos vencidos, pocos píxeles, sin clima/climatología, ruta manual y scheduler sin firma, caso válido que publica y limpia el rechazo).

### OR-02 · Variables de la predicción

- `backend/app/ml/drought.py::features_with_imputation` lee `radiation_mj_m2` (el campo real del esquema) y distingue cero de ausente para NDVI/NDWI/lluvia. `features_from_analysis` se mantiene como envoltorio. `GET /lots/{id}/prediccion` devuelve `imputadas` y el detalle del lote las muestra.
- Pruebas: dos casos nuevos en `backend/tests/test_predict.py` (radiación 13,5 se conserva, NDVI 0 se conserva, ausentes se reportan).

### OR-03 · CI

- Jobs `backend` (Python 3.11, `pytest`), `front` (Node 22, `npm ci`, build SSR, `ng test --no-watch`) y `contracts` (Hardhat en proceso). Sin secretos; permisos `contents: read`.
- Pendiente: primera ejecución real en GitHub y, si se quiere bloquear merges, marcar los tres jobs como checks requeridos en la protección de rama (lo decide un responsable del repo).

### Verificación realizada (2026-12-11, CC-01)

- Backend: 53 pruebas. Frontend: build SSR (2 rutas prerenderizadas) y 16 pruebas. Contratos: 45 pruebas.
- `deploy.ts` ejecutado contra la red Hardhat efímera (camino MockUSDC) sin dejar archivos.
- Por RPC de sólo lectura: los RPC públicos de Fuji y mainnet aceptan CORS y responden 43113/43114; el USDC
  de Circle en Fuji tiene 6 decimales y el de mainnet devuelve el símbolo `USDC`.
- No se desplegó en Fuji ni se probó en un navegador con wallet.

### Verificación realizada (2026-12-10)

- Backend: 49 pruebas, ejecutadas también desde un directorio sin `.env` para imitar CI.
- Frontend: build de producción con SSR (2 rutas prerenderizadas) y 13 pruebas.
- Contratos: 41 pruebas en Hardhat local.
- Migración: una copia de `backend/data/orbitag.db` abre con el esquema nuevo y conserva sus 3 métricas.
- No se probó contra proveedores reales, la L1 ni un navegador.

### Limitaciones conocidas y decisiones abiertas

1. **Umbrales provisionales** de OR-01: definirlos por cultivo/región con agronomía (relacionado con OR-14).
2. El scheduler registra un rechazo en **cada** corrida mientras falte evidencia (cada 30 min por defecto). Deduplicar o resumir en OR-06.
3. El contrato todavía acepta liquidar con una métrica antigua válidamente firmada; eso es OR-13.
4. Si falta NDWI, `chain.push_metrics` sigue publicando el umbral para que el trigger no se dispare. Revisar en OR-13 si debe bloquear la publicación.
5. `observed_at` sólo registra la escena óptica; radar y clima no se persisten por separado y `data_hash` no incluye sus fechas (sí los IDs de escena).
6. En la demo local se aceptan Sentinel simulados, pero el clima sigue siendo obligatorio: sin Internet, la demo local no publica.

### Cómo continuar

1. Leer `AGENTS.md` y este registro. Revisar `git status`: `render.yaml`, `front/src/index.html` y `front/src/server.ts` ya tenían cambios del usuario antes de este trabajo; no revertirlos.
2. Verificar: `cd backend && .venv/bin/python -m pytest -q` (o crear el venv con `pip install -r requirements-dev.txt`), `cd front && npm run build && npx ng test --no-watch`, `cd contracts && npx hardhat test --network hardhat`.
3. Si hay una clave con AVAX de test disponible (pedírsela al usuario; no usar claves sin su
   autorización), completar el **deploy en Fuji** de CC-01 y verificar en el navegador: carga del
   mercado vía `/rpc`, alta de lote, inversión con USDC de Circle y una publicación del oráculo.
4. Siguiente tarea de código: **OR-04** (límites de geometría/período en `backend/app/schemas.py` y `routers/lots.py`; política de métodos, tamaño de batch y rango de bloques en `routers/rpc.py`). Criterio de aceptación arriba. Antes de cambiar el RPC, listar los métodos que usa viem en `front/src/app/core/{lots,wallet}.service.ts` para no romper el mercado ni el detalle.
5. Al terminar, actualizar la tabla «Estado por tarea», la sección de verificación y las limitaciones.
