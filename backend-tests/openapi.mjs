/** Compares answers of the backend with ../docs/openapi.yaml. */
import fs from 'node:fs';
import path from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { parse } from 'yaml';

export const api = parse(fs.readFileSync(path.join(import.meta.dirname, '../docs/openapi.yaml'), 'utf8'));

const lookUp = (node) => (node?.$ref ? node.$ref.slice(2).split('/').reduce((value, key) => value[key], api) : node);

// A field that the document does not name is an error too
const withoutExtraFields = (node) => {
  if (Array.isArray(node)) return node.map(withoutExtraFields);
  if (node === null || typeof node !== 'object') return node;
  const copy = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, withoutExtraFields(value)]));
  const isObjectSchema = [node.type].flat().includes('object') && node.properties;
  return isObjectSchema ? { additionalProperties: false, ...copy } : copy;
};
const ajv = new Ajv({ strict: false, validateFormats: false, allErrors: true });
ajv.addSchema({ $id: 'api', components: withoutExtraFields(api.components) });
const validators = new Map();
const validatorOf = (schema) => {
  if (!validators.has(schema)) {
    const absolute = JSON.parse(JSON.stringify(withoutExtraFields(schema)).replaceAll('"#/components/', '"api#/components/'));
    validators.set(schema, ajv.compile(absolute));
  }
  return validators.get(schema);
};

// Fixed words win over parameters: /photos/delete is not a photo
const routes = Object.keys(api.paths)
  .sort((a, b) => a.split('{').length - b.split('{').length)
  .map((route) => [route, new RegExp(`^${route.replaceAll('.', '\\.').replace(/\{\w+\}/g, '[^/]+')}$`)]);

/** Throws when the document does not describe this answer. Unknown routes and methods are for the caller to judge. */
export function checkAnswer(method, url, { status, text, json }) {
  const address = url.split('?')[0];
  const matches = routes.filter(([, pattern]) => pattern.test(address)).map(([route]) => route);
  const route = matches.find((name) => api.paths[name][method.toLowerCase()]);
  if (!route || status === 405) return;

  const where = `docs/openapi.yaml, ${method} ${route}, ${status}`;
  const answer = lookUp(api.paths[route][method.toLowerCase()].responses[status]);
  if (!answer) {
    if (status === 500) return; // Described once for all routes
    throw new Error(`${where}: this status is not described. Answer: ${text.slice(0, 200)}`);
  }
  const schema = answer.content?.['application/json']?.schema;
  if (!schema) return;
  const isValid = validatorOf(schema);
  if (!isValid(json)) {
    const problems = isValid.errors.map((e) => `${e.instancePath || '/'} ${e.message} ${JSON.stringify(e.params)}`);
    throw new Error(`${where}:\n${problems.join('\n')}`);
  }
}
