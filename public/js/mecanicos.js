// Guardamos todos los mecanicos aqui
let todosLosMecanicos = [];

// Funcion para cargar los datos de los mecanicos
async function cargarMecanicos() {
  try {
    const response = await fetch("/mecanicos/api/detallados");

    if (!response.ok) {
      throw new Error(`Error HTTP: ${response.status}`);
    }

    const mecanicos = await response.json();
    todosLosMecanicos = mecanicos;

    actualizarTablaMecanicos(mecanicos);
    actualizarContadores(mecanicos);
    actualizarGestionEstados(mecanicos);
  } catch (error) {
    console.error("Error al cargar mecanicos:", error);
    document.getElementById("tablaMecanicos").innerHTML =
      '<tr><td colspan="5" class="text-center py-4 text-red-500">Error al cargar mecanicos: ' +
      error.message +
      "</td></tr>";
  }
}

// Funcion para actualizar la tabla con los datos de los mecanicos
function actualizarTablaMecanicos(mecanicos) {
  const tbody = document.getElementById("tablaMecanicos");

  if (!mecanicos || mecanicos.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="5" class="text-center py-4 text-gray-500">No hay mecanicos registrados</td></tr>';
    return;
  }

  tbody.innerHTML = mecanicos
    .map((mecanico) => {
      // Definimos el color segun el estado del mecanico
      const getEstadoInfo = (estado) => {
        const estadoLower = estado?.toLowerCase() || "libre";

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

      // Informacion sobre la sesion de trabajo activa
      let sesionInfo = '<span class="text-gray-400 text-sm">—</span>';
      let tiempoRestante = '<span class="text-gray-400 text-sm">—</span>';

      if (mecanico.tiene_sesion_activa) {
        // (Ajustado en Paso 14.1) 'sesion_activa' ahora solo es la 'iniciada' o 'en_pausa'
        if (mecanico.sesion_activa) {
          const ticketPlaca =
            mecanico.sesion_activa.ticket_info?.cliente_placa || "N/A";
          sesionInfo = `
            <div class="text-sm">
              <div class="font-medium">Placa ${ticketPlaca}</div>
              <div class="text-gray-500 text-xs">
                ${
                  mecanico.sesion_activa.estado === "en_pausa"
                    ? "⏸️ En pausa"
                    : "▶️ Activa"
                }
              </div>
            </div>
          `;
        } else if (mecanico.carga_actual > 0) {
           // Si tiene carga pero no sesión activa, significa que están 'asignadas'
          sesionInfo = `
            <div class="text-sm">
              <div class="font-medium text-blue-700">${mecanico.carga_actual} en espera</div>
            </div>
          `;
        }

        if (mecanico.tiempo_restante > 0) {
          tiempoRestante = `
            <span class="bg-orange-100 text-orange-800 px-2 py-1 rounded-full text-sm font-medium">
              ⏱️ ${mecanico.tiempo_restante} min
            </span>
          `;
        }
      } else if (mecanico.estado === "libre") {
        tiempoRestante =
          '<span class="bg-green-100 text-green-800 px-2 py-1 rounded-full text-sm">✅ Disponible</span>';
      }

    
      return `
        <tr class="border-t hover:bg-gray-50">
          <td class="py-3 px-4">
            <div class="font-semibold">${mecanico.nombre}</div>
            <div class="text-sm text-gray-500">🔧 ${
              mecanico.especialidad
            }</div>
            ${
              mecanico.telefono_contacto
                ? `<div class="text-xs text-gray-400">📞 ${mecanico.telefono_contacto}</div>`
                : ""
            }
          </td>
          <td class="py-3 px-4">
            <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
              estadoInfo.color
            }">
              ${estadoInfo.icon} ${mecanico.estado}
            </span>
          </td>
          <td class="py-3 px-4">
            <div class="text-sm">
              <div class="font-semibold">Asignados (Cola): ${
                mecanico.carga_actual || 0
              }</div>
              <div class="text-xs text-gray-500">Completados (Eq): ${
                mecanico.carga_historica_periodo || 0
              }</div>
            </div>
          </td>
          <td class="py-3 px-4">${tiempoRestante}</td>
          <td class="py-3 px-4">${sesionInfo}</td>
        </tr>
      `;
     
    })
    .join("");
}

// Funcion para actualizar los numeros de cada estado
function actualizarContadores(mecanicos) {
  // (Lógica de contadores corregida en Paso 14.1/9.3.1)
  const libres = mecanicos.filter(
    (m) => m.estado === "libre" && !m.tiene_sesion_activa
  ).length;
  const ocupados = mecanicos.filter(
    (m) => m.estado === "ocupado" || (m.tiene_sesion_activa && m.estado !== 'en_pausa')
  ).length;
  const enPausa = mecanicos.filter((m) => m.estado === "en_pausa").length;
  const ausentes = mecanicos.filter((m) => m.estado === "ausente").length;


  document.getElementById("contadorLibres").textContent = libres;
  document.getElementById("contadorOcupados").textContent = ocupados;
  document.getElementById("contadorPausa").textContent = enPausa;
  document.getElementById("contadorAusentes").textContent = ausentes;
}

// Funcion para actualizar la seccion de cambiar estados
function actualizarGestionEstados(mecanicos) {
  const container = document.getElementById("gestionEstadosContainer");

  if (!mecanicos || mecanicos.length === 0) {
    container.innerHTML =
      '<div class="text-center text-gray-500">No hay mecanicos para gestionar</div>';
    return;
  }

  container.innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      ${mecanicos
        .map(
          (mecanico) => `
        <div class="border border-gray-200 rounded-lg p-4">
          <div class="flex justify-between items-start mb-3">
            <h4 class="font-semibold">${mecanico.nombre}</h4>
            <span class="text-xs ${
              mecanico.estado === "libre"
                ? "bg-green-100 text-green-800"
                : mecanico.estado === "ocupado"
                ? "bg-yellow-100 text-yellow-800"
                : mecanico.estado === "en_pausa"
                ? "bg-blue-100 text-blue-800"
                : "bg-red-100 text-red-800"
            } px-2 py-1 rounded-full">
              ${mecanico.estado}
            </span>
          </div>
          
          <form action="/mecanicos/estado" method="POST" class="space-y-2">
            <!-- (Corregido en Paso 9.3.1 - Usa _id) -->
            <input type="hidden" name="mecanicoId" value="${mecanico._id}">
            
            <select name="estado" class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500">
              <option value="libre" ${
                mecanico.estado === "libre" ? "selected" : ""
              }>Libre (Reactivar)</option>
              <option value="en_pausa" ${
                mecanico.estado === "en_pausa" ? "selected" : ""
              }>En Pausa (General)</option>
              <option value="ausente" ${
                mecanico.estado === "ausente" ? "selected" : ""
              }>Ausente (Deshabilitar)</option>
            </select>
            
            <input type="text" name="comentario" placeholder="Motivo del cambio..." 
                   value=""
                   class="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500">
            
            <button type="submit" class="w-full bg-blue-600 text-white px-3 py-2 rounded-lg hover:bg-blue-700 transition text-sm">
              Actualizar Estado
            </button>
          </form>
        </div>
      `
        )
        .join("")}
    </div>
  `;
}

// Cuando la pagina carga, ejecutamos estas funciones
document.addEventListener("DOMContentLoaded", function () {
  cargarMecanicos();

  // Actualizamos cada 30 segundos para tener datos frescos
  setInterval(() => {
    cargarMecanicos();
  }, 30000);
});
