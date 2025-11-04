// Variables para guardar datos
let sugerenciaGlobal = null;
let mecanicosDisponibles = [];

// Cargar la sugerencia del sistema al inicio
async function cargarSugerenciaInicial() {
  try {
    const response = await fetch("/tickets/sugerencia-inicial");

    if (!response.ok) {
      throw new Error(`Error HTTP: ${response.status}`);
    }

    const result = await response.json();

    if (result.success && result.sugerencia) {
      sugerenciaGlobal = result.sugerencia;
      mostrarSugerenciaInicial(result.sugerencia);
    }
  } catch (error) {
    console.error("Error al cargar sugerencia inicial:", error);
  }
}

// Mostrar la sugerencia del sistema en la pagina
function mostrarSugerenciaInicial(sugerencia) {
  const container = document.getElementById("sugerenciaInicialContainer");
  const content = document.getElementById("sugerenciaInicialContent");

  if (!container || !content) return;

  if (sugerencia.mecanico) {
    let colorClass = "border-yellow-400 bg-yellow-50";
    let textoEstado = "🟡 Sugerencia Media";

    if (sugerencia.sugerencia === "alta") {
      colorClass = "border-green-400 bg-green-50";
      textoEstado = "🟢 Sugerencia Alta";
    } else if (sugerencia.sugerencia === "baja") {
      colorClass = "border-red-400 bg-red-50";
      textoEstado = "🔴 Sugerencia Baja";
    }

    content.innerHTML = `
      <div class="border-2 ${colorClass} p-4 rounded-lg">
       <div class="flex justify-between items-start mb-2">
        <h4 class="font-semibold text-lg">${sugerencia.mecanico.nombre}</h4>
        <span class="text-sm font-medium">${textoEstado}</span>
       </div>
       <div class="grid grid-cols-2 gap-2 text-sm">
        <div><span class="font-medium">Estado:</span> ${sugerencia.mecanico.estado}</div>
        <div><span class="font-medium">Tiempo Prox.:</span> ${sugerencia.tiempo_estimado || 0} min</div>
        <div><span class="font-medium">Carga Actual (Cola):</span> ${sugerencia.mecanico.carga_actual || 0}</div>
        <div><span class="font-medium">Carga Histórica (Eq):</span> ${sugerencia.mecanico.carga_historica_periodo || 0}</div>
       </div>
       <p class="text-xs text-gray-600 mt-2">💡 Esta es la mejor opcion si el cliente desea ser atendido inmediatamente</p>
      </div>
     `;
    container.classList.remove("hidden");
  } else {
    content.innerHTML = `
      <div class="border-2 border-red-400 bg-red-50 p-4 rounded-lg">
       <p class="font-semibold">❌ No hay mecanicos disponibles</p>
       <p class="text-sm mt-1">${sugerencia.motivo || "Todos los mecanicos estan ocupados o sobrecargados"}</p>
      </div>
     `;
    container.classList.remove("hidden");
  }
}

// Manejar cuando el usuario cambia las opciones de asignacion
function bindRadioTipoAsignacion() {
  const radios = document.querySelectorAll('input[name="tipo_asignacion"]');
  radios.forEach((radio) => {
    radio.addEventListener("change", function () {
      // Ocultar todos los selectores adicionales
      const selectorMecanicoDiv = document.getElementById("selectorMecanico");
      const fechaReservaContainer = document.getElementById("fechaReservaContainer");
      if (selectorMecanicoDiv) selectorMecanicoDiv.classList.add("hidden");
      if (fechaReservaContainer) fechaReservaContainer.classList.add("hidden");

      if (this.value === "manual") {
        if (selectorMecanicoDiv) selectorMecanicoDiv.classList.remove("hidden");
        cargarMecanicosParaSelector(); // Carga el selector de Opción 3
      } else if (this.value === "reserva") {
        if (fechaReservaContainer) fechaReservaContainer.classList.remove("hidden");
        // Poner como fecha minima el dia de hoy en formato local
        const now = new Date();
        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
        const fechaInput = document.querySelector('input[name="fecha_reserva"]');
        if (fechaInput) fechaInput.min = now.toISOString().slice(0, 16);

        cargarMecanicosParaSelectorReserva(); // Carga el selector de Opción 4
      }
    });
  });
}

// Cargar la lista de mecanicos para el selector manual (Opción 3)
async function cargarMecanicosParaSelector() {
  try {
    const response = await fetch("/mecanicos/api/detallados");
    if (!response.ok) throw new Error(`Error HTTP: ${response.status}`);
    const mecanicos = await response.json();

    // selector para MANUAL (coincide con EJS corregido)
    const selector = document.getElementById("selectorManualMecanico") || document.querySelector('select[name="mecanico_id_manual"]');
    if (!selector) return;

    selector.innerHTML = '<option value="">-- Seleccione un mecanico --</option>';

    mecanicos
      .filter((m) => m.estado !== "ausente")
      .forEach((mecanico) => {
        const option = document.createElement("option");
        option.value = mecanico._id;

        let estadoTexto = "";
        if (mecanico.estado === "libre") estadoTexto = '🟢 Libre';
        else if (mecanico.estado === "en_pausa") estadoTexto = '🔵 En pausa';
        else estadoTexto = `🟡 Ocupado (~${mecanico.tiempo_restante} min)`;

        option.textContent = `${mecanico.nombre} (${estadoTexto}) - Carga Eq: ${mecanico.carga_historica_periodo || 0}`;
        selector.appendChild(option);
      });
  } catch (error) {
    console.error("Error al cargar mecanicos para selector:", error);
  }
}


async function cargarMecanicosParaSelectorReserva() {
  try {
    const response = await fetch("/mecanicos/api/detallados");
    if (!response.ok) {
      throw new Error(`Error HTTP: ${response.status}`);
    }
    const mecanicos = await response.json();

    const selector = document.getElementById("selectorReservaMecanico");
    if (!selector) return;
    // Empezamos con la opción "Cualquiera" (valor "")
    selector.innerHTML = '<option value="">-- Cualquiera (Cola General) --</option>';

    mecanicos
      .filter((m) => m.estado !== "ausente")
      .forEach((mecanico) => {
        const option = document.createElement("option");
        option.value = mecanico._id;

        let estadoTexto = "";
        if (mecanico.estado === "libre") estadoTexto = "🟢 Libre";
        else if (mecanico.estado === "en_pausa") estadoTexto = "🔵 En pausa";
        else estadoTexto = `🟡 Ocupado (~${mecanico.tiempo_restante} min)`;

        option.textContent = `${mecanico.nombre} (${estadoTexto}) - Carga Eq: ${mecanico.carga_historica_periodo || 0}`;
        selector.appendChild(option);
      });
  } catch (error) {
    console.error("Error al cargar mecanicos para selector de reserva:", error);
  }
}


// Manejar cuando se envia el formulario
document
  .getElementById("formTicket")
  .addEventListener("submit", async function (e) {
    e.preventDefault();

    const submitBtn = this.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = "⏳ Creando...";
    submitBtn.disabled = true;

    try {
      const formData = new FormData(this);
      const data = Object.fromEntries(formData);

      // Validaciones segun tipo de asignacion
      if (data.tipo_asignacion === "manual" && !data.mecanico_id_manual) {
        mostrarAlerta("❌ Por favor seleccione un mecanico", "error");
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
        return;
      }

      if (data.tipo_asignacion === "reserva" && !data.fecha_reserva) {
        mostrarAlerta(
          "❌ Por favor seleccione una fecha para la reserva",
          "error"
        );
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
        return;
      }

      // Consolidar mecanico_id final
      let final_mecanico_id = null;
      if (data.tipo_asignacion === "manual") final_mecanico_id = data.mecanico_id_manual;
      else if (data.tipo_asignacion === "reserva") final_mecanico_id = data.mecanico_id_reserva;

      delete data.mecanico_id_manual;
      delete data.mecanico_id_reserva;

      if (final_mecanico_id && final_mecanico_id !== "") data.mecanico_id = final_mecanico_id;

      if (data.tipo_asignacion !== "reserva") delete data.fecha_reserva;

      // Enviar los datos al servidor
      const response = await fetch("/tickets", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      // (Corregido en Paso 19)
      if (!response.ok) {
        const errorResult = await response.json().catch(() => ({}));
        throw new Error(errorResult.error || `Error HTTP ${response.status}`);
      }

      const result = await response.json();

      if (result.success) {
        mostrarAlerta("✅ " + result.mensaje, "success");

        // Limpiar el formulario
        this.reset();
        resetOpcionesAsignacion(); // (Corregido en Paso 19)

        // Actualizar la informacion en pantalla
        cargarSugerenciaInicial();
        cargarMecanicos();
        cargarColaTickets();
        cargarTicketsRecientes();
      } else {
        mostrarAlerta("❌ " + (result.error || 'Error desconocido'), 'error');
      }
    } catch (error) {
      console.error("Error:", error);
      mostrarAlerta(`❌ Error al crear el ticket: ${error.message}`, 'error');
    } finally {
      submitBtn.innerHTML = originalText;
      submitBtn.disabled = false;
    }
  });

// Volver a la opcion por defecto en el formulario
function resetOpcionesAsignacion() {
  const opcionCola = document.getElementById("opcion_cola_general");
  if (opcionCola) opcionCola.checked = true;
  const selectorMecanicoDiv = document.getElementById("selectorMecanico");
  if (selectorMecanicoDiv) selectorMecanicoDiv.classList.add("hidden");
  const fechaReservaContainer = document.getElementById("fechaReservaContainer");
  if (fechaReservaContainer) fechaReservaContainer.classList.add("hidden");
}

// Cargar la lista de mecanicos disponibles (panel derecho)
async function cargarMecanicos() {
  try {
    // Usamos la API detallada para tener toda la info
    const response = await fetch("/mecanicos/api/detallados");

    if (!response.ok) {
      throw new Error(`Error HTTP: ${response.status}`);
    }

    const mecanicos = await response.json();

    const container = document.getElementById("mecanicosContainer");

    if (!mecanicos || mecanicos.length === 0) {
      container.innerHTML =
        '<div class="text-center text-gray-500">No hay mecanicos registrados</div>';
      return;
    }

    container.innerHTML = mecanicos
      .map((mecanico) => {
        // Definir el color segun el estado del mecanico
        const getEstadoInfo = (estado) => {
          const estadoLower = (estado || "").toLowerCase();

          if (estadoLower === "libre" || estadoLower === "disponible") {
            return { color: "bg-green-100 text-green-800", icon: "🟢" };
          } else if (estadoLower === "ocupado") {
            return { color: "bg-yellow-100 text-yellow-800", icon: "🟡" };
          } else if (estadoLower.includes("pausa")) {
            return { color: "bg-blue-100 text-blue-800", icon: "🔵" };
          } else if (estadoLower === "ausente") {
            return { color: "bg-red-100 text-red-800", icon: "🔴" };
          } else {
            return { color: "bg-gray-100 text-gray-800", icon: "⚫" };
          }
        };

        const estadoInfo = getEstadoInfo(mecanico.estado);

        return `
         <div class="border border-gray-200 rounded-lg p-3">
          <div class="flex justify-between items-center mb-2">
           <span class="font-semibold">${mecanico.nombre}</span>
           <span class="text-xs ${estadoInfo.color} px-2 py-1 rounded-full">
            ${estadoInfo.icon} ${mecanico.estado}
           </span>
          </div>
          <div class="text-sm text-gray-600 space-y-1">
           <div>🔧 ${mecanico.especialidad || "-"}</div>
           <div>📊 Carga Actual: ${mecanico.carga_actual || 0}</div>
           <div class="text-xs text-gray-500">📈 Carga Histórica: ${mecanico.carga_historica_periodo || 0}</div>
          </div>
         </div>
        `;
      })
      .join("");
  } catch (error) {
    console.error("Error al cargar mecanicos:", error);
    const container = document.getElementById("mecanicosContainer");
    if (container) container.innerHTML =
      '<div class="text-center text-red-500">Error al cargar mecanicos: ' +
      error.message +
      "</div>";
  }
}

// Cargar los tickets que estan esperando en cola
async function cargarColaTickets() {
  try {
    const response = await fetch("/tickets?estado=en_cola");

    if (!response.ok) {
      throw new Error(`Error HTTP: ${response.status}`);
    }

    const result = await response.json();

    const container = document.getElementById("colaContainer");

    if (result.success && result.tickets && result.tickets.length > 0) {
      // (Corregido en Paso 9.1 - Muestra 'index + 1')
      container.innerHTML = result.tickets
        .map(
          (ticket, index) => `
      <div class="border border-gray-200 rounded-lg p-3">
       <div class="flex justify-between items-center mb-1">
        <span class="font-medium">${ticket.cliente_nombre}</span>
        <span class="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
         Posición: ${index + 1}
        </span>
       </div>
       <div class="text-sm text-gray-600">
         <div>🚗 ${ticket.cliente_placa} - ${ticket.cliente_departamento_placa}</div>
        <div>📝 ${ticket.motivo_servicio || "Sin descripcion"}</div>
       </div>
      </div>
     `
        )
        .join("");
    } else {
      container.innerHTML =
        '<div class="text-center text-gray-500">No hay tickets en cola</div>';
    }
  } catch (error) {
    console.error("Error al cargar cola:", error);
    document.getElementById("colaContainer").innerHTML =
      '<div class="text-center text-red-500">Error al cargar cola: ' +
      error.message +
      "</div>";
  }
}

// Cargar los tickets mas recientes
async function cargarTicketsRecientes() {
  try {
    const response = await fetch("/tickets?limit=5");

    if (!response.ok) {
      throw new Error(`Error HTTP: ${response.status}`);
    }

    const result = await response.json();

    const container = document.getElementById("ticketsRecientesContainer");

    if (result.success && result.tickets && result.tickets.length > 0) {
      container.innerHTML = result.tickets
        .slice(0, 5)
        .map((ticket) => {
          let estadoColor = "bg-gray-100 text-gray-800";
          if (ticket.estado === "asignado") estadoColor = "bg-yellow-100 text-yellow-800";
          if (ticket.estado === "en_progreso") estadoColor = "bg-blue-100 text-blue-800";
          if (ticket.estado === "finalizado") estadoColor = "bg-green-100 text-green-800";

          return `
      <div class="border border-gray-200 rounded-lg p-2">
       <div class="flex justify-between items-center mb-1">
        <span class="font-medium text-sm">${ticket.cliente_nombre}</span>
        <span class="text-xs ${estadoColor} px-2 py-1 rounded-full">${ticket.estado}</span>
       </div>
       <div class="text-xs text-gray-600">
        🚗 ${ticket.cliente_placa} • ⏱ ${new Date(ticket.createdAt).toLocaleTimeString()}
       </div>
      </div>
     `;
        })
        .join("");
    } else {
      container.innerHTML =
        '<div class="text-center text-gray-500">No hay tickets recientes</div>';
    }
  } catch (error) {
    console.error("Error al cargar tickets recientes:", error);
    document.getElementById("ticketsRecientesContainer").innerHTML =
      '<div class="text-center text-red-500">Error al cargar tickets: ' +
      error.message +
      "</div>";
  }
}

// Mostrar mensajes al usuario
function mostrarAlerta(mensaje, tipo) {
  const container = document.getElementById("alertContainer");
  if (!container) return;

  const alertClass =
    tipo === "success"
      ? "bg-green-100 border-green-400 text-green-700"
      : "bg-red-100 border-red-400 text-red-700";

  const alertDiv = document.createElement("div");
  alertDiv.className = `border ${alertClass} px-4 py-3 rounded relative mb-4`;
  alertDiv.innerHTML = `
   <span class="block sm:inline">${mensaje}</span>
   <button onclick="this.parentElement.remove()" class="absolute top-0 right-0 px-4 py-3">
    <span class="text-2xl">&times;</span>
   </button>
  `;

  container.appendChild(alertDiv);

  // Quitar el mensaje despues de 5 segundos
  setTimeout(() => {
    if (alertDiv.parentElement) {
      alertDiv.remove();
    }
  }, 5000);
}

// Limpiar todo el formulario
function resetForm() {
  const form = document.getElementById("formTicket");
  if (form) form.reset();
  resetOpcionesAsignacion();
}

// Cuando la pagina carga, ejecutar estas funciones
document.addEventListener("DOMContentLoaded", function () {
  bindRadioTipoAsignacion();
  cargarSugerenciaInicial();
  cargarMecanicos();
  cargarColaTickets();
  cargarTicketsRecientes();

  // Actualizar la informacion cada 30 segundos
  setInterval(() => {
    cargarSugerenciaInicial();
    cargarMecanicos();
    cargarColaTickets();
    cargarTicketsRecientes();
  }, 30000);
});
