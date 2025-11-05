// Bot-Telegram/bot.js
// 1. Importar session y Scenes
import { Telegraf, session, Scenes } from "telegraf";
// 2. Importar la escena que crearemos
import { pausaScene } from "./botScenes.js";

const TOKEN = "8395465688:AAGf456mvTsevSd9mxvTbzQhHjSTv95TnQY";

if (!TOKEN) {
  console.error("¡No se encontró el token de Telegram!");
  process.exit(1);
}

const bot = new Telegraf(TOKEN);



// 3. Crear el "Administrador de Escenas" (Stage)
const stage = new Scenes.Stage([pausaScene]); // Registramos nuestra escena

// 4. Registrar la "Memoria" (Session)

bot.use(session());

// 5. Registrar el "Administrador de Escenas"
bot.use(stage.middleware());



console.log("✅ Bot de Telegram inicializado con Session y Stage.");

// Exportamos la instancia del bot para usarla en otros archivos
export default bot;
