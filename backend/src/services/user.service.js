"use strict";

const { User } = require("../models");
const { ValidationError, NotFoundError, ConflictError } = require("../shared/errors");
const { requiredString, oneOf, uuid } = require("../shared/validate");
const { USER_ROLES } = require("../domain/constants");
const { hashPassword, userDto } = require("./auth.service");
const { parseEmail, parseWhatsapp } = require("./contact.service");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Contato público do usuário (2026-11-26): aparece na página dos pacotes de que ele é responsável. Separado do e-mail
// de login; os dois campos são opcionais. Só os enviados mudam.
function parseContact(body) {
  const out = {};
  if (body.contactEmail !== undefined) out.contactEmail = parseEmail(body.contactEmail, "contactEmail");
  if (body.contactWhatsapp !== undefined) out.contactWhatsapp = parseWhatsapp(body.contactWhatsapp, "contactWhatsapp");
  return out;
}

// Usuários excluídos (deleted_at) não aparecem e não podem ser editados; só voltam por uma nova inclusão do e-mail.
async function list() {
  const users = await User.findAll({ where: { deletedAt: null }, order: [["name", "ASC"]] });
  return users.map(userDto);
}

async function findExisting(id) {
  const user = await User.findOne({ where: { id: uuid(id, "id"), deletedAt: null } });
  if (!user) throw new NotFoundError("User not found.");
  return user;
}

async function create(body) {
  const email = requiredString(body.email, "email").toLowerCase();
  if (!EMAIL_RE.test(email)) throw new ValidationError("Invalid email.", { field: "email", code: "invalid" });
  const name = requiredString(body.name, "name", { max: 120 });
  const role = oneOf(body.role || "seller", "role", USER_ROLES);
  const contact = parseContact(body);
  const passwordHash = await hashPassword(body.password);
  const existing = await User.findOne({ where: { email } });
  if (existing && !existing.deletedAt) throw new ConflictError("A user with this email already exists.", { field: "email" }, "EMAIL_TAKEN");
  if (existing) {
    // E-mail de usuário excluído: reativa o mesmo registro, com os dados informados agora (o histórico continua ligado).
    Object.assign(existing, { name, role, passwordHash, active: true, deletedAt: null, contactEmail: null, contactWhatsapp: null, ...contact });
    await existing.save();
    return { ...userDto(existing), reactivated: true };
  }
  const user = await User.create({ email, name, role, passwordHash, active: true, ...contact });
  return userDto(user);
}

// Exclusão lógica. Ninguém exclui a si mesmo; como só admin ativo exclui, sempre sobra pelo menos um admin ativo.
// A sessão aberta do excluído cai na próxima requisição (viewer.service.js só aceita usuário ativo e não excluído).
async function remove(id, actingUserId) {
  const user = await findExisting(id);
  if (user.id === actingUserId) throw new ValidationError("You cannot delete yourself.", { field: "id", code: "self" }, "USER_DELETE_SELF");
  user.active = false;
  user.deletedAt = new Date();
  await user.save();
}

async function update(id, body, actingUserId) {
  const user = await findExisting(id);
  const isSelf = user.id === actingUserId;

  if (body.name !== undefined) user.name = requiredString(body.name, "name", { max: 120 });
  if (body.role !== undefined) {
    const role = oneOf(body.role, "role", USER_ROLES);
    if (isSelf && role !== "admin") throw new ValidationError("You cannot remove your own administrator role.", { field: "role", code: "self" });
    user.role = role;
  }
  if (body.active !== undefined) {
    if (typeof body.active !== "boolean") throw new ValidationError("Invalid field: active", { field: "active", code: "invalid" });
    if (isSelf && !body.active) throw new ValidationError("You cannot deactivate yourself.", { field: "active", code: "self" });
    user.active = body.active;
  }
  Object.assign(user, parseContact(body));
  if (body.password) user.passwordHash = await hashPassword(body.password);
  await user.save();
  return userDto(user);
}

// Minha conta: os próprios dados e o próprio contato público.
async function getOwn(userId) {
  return userDto(await findExisting(userId));
}

async function updateOwnContact(userId, body) {
  const user = await findExisting(userId);
  Object.assign(user, parseContact({ contactEmail: body.contactEmail ?? null, contactWhatsapp: body.contactWhatsapp ?? null }));
  await user.save();
  return userDto(user);
}

// Equipe para os campos "Responsável" (a lista de usuários completa é só do admin): usuários ativos, só id e nome.
async function team() {
  const users = await User.findAll({ where: { active: true, deletedAt: null }, attributes: ["id", "name"], order: [["name", "ASC"]] });
  return users.map((u) => ({ id: u.id, name: u.name }));
}

module.exports = { list, create, update, remove, getOwn, updateOwnContact, team };
