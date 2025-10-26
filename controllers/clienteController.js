import { Cliente } from "../models/Cliente.js";
// import {  registrarTurno } from "./turnoController.js";

let clientes = [];

// Mostrar el formulario para registrar cliente
export const mostrarFormulario = (req, res) => {
  res.render("cliente_form");
};

// Registrar un nuevo cliente en el sistema
export const registrarCliente = (req, res) => {
  const { nombre, telefono, placa, servicio } = req.body;
  const nuevoCliente = new Cliente(nombre, telefono, placa, servicio);
  clientes.push(nuevoCliente);

  // Agregar un turno automatico (se puede mejorar despues)
  agregarTurno(nuevoCliente, { nombre: "Carlos Perez" });

  res.redirect("/");
};