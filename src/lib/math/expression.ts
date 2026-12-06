/**
 * Restricted mathematical expression parser and evaluator.
 *
 * Model output is untrusted, so this module deliberately avoids `eval`,
 * `Function`, and general-purpose math libraries. The grammar is fixed,
 * identifiers are allow-listed, and an expression is compiled to a small AST
 * before evaluation. Unsupported syntax is rejected with an `ExpressionError`
 * instead of being partially evaluated.
 */

export const MAX_EXPRESSION_LENGTH = 1_000;
export const MAX_EXPRESSION_TOKENS = 512;
export const MAX_EXPRESSION_DEPTH = 64;
export const MAX_EXPRESSION_VARIABLES = 4;
export const MAX_FUNCTION_ARGUMENTS = 8;

const DEFAULT_VARIABLES: readonly string[] = ["x"];
const MAX_NAME_LENGTH = 32;

const CONSTANTS: ReadonlyMap<string, number> = new Map([
  ["e", Math.E],
  ["pi", Math.PI],
  ["tau", 2 * Math.PI],
]);

type FunctionDefinition = {
  minArgs: number;
  maxArgs: number;
  evaluate: (args: number[]) => number;
};

function oneArgument(evaluate: (value: number) => number): FunctionDefinition {
  return {
    minArgs: 1,
    maxArgs: 1,
    evaluate: (args) => evaluate(args[0]),
  };
}

const FUNCTIONS: ReadonlyMap<string, FunctionDefinition> = new Map([
  ["sin", oneArgument(Math.sin)],
  ["cos", oneArgument(Math.cos)],
  ["tan", oneArgument(Math.tan)],
  ["asin", oneArgument(Math.asin)],
  ["acos", oneArgument(Math.acos)],
  ["atan", oneArgument(Math.atan)],
  ["sinh", oneArgument(Math.sinh)],
  ["cosh", oneArgument(Math.cosh)],
  ["tanh", oneArgument(Math.tanh)],
  ["sqrt", oneArgument(Math.sqrt)],
  ["cbrt", oneArgument(Math.cbrt)],
  ["abs", oneArgument(Math.abs)],
  ["exp", oneArgument(Math.exp)],
  ["ln", oneArgument(Math.log)],
  ["log10", oneArgument(Math.log10)],
  ["floor", oneArgument(Math.floor)],
  ["ceil", oneArgument(Math.ceil)],
  // School-style rounding: halfway values go away from zero, so
  // round(-2.5) is -3 rather than Math.round's -2.
  [
    "round",
    oneArgument((value) => {
      const rounded = Math.round(Math.abs(value));
      return value < 0 && rounded !== 0 ? -rounded : rounded;
    }),
  ],
  ["sign", oneArgument(Math.sign)],
  [
    "atan2",
    {
      minArgs: 2,
      maxArgs: 2,
      evaluate: (args) => Math.atan2(args[0], args[1]),
    },
  ],
  [
    "min",
    {
      minArgs: 2,
      maxArgs: MAX_FUNCTION_ARGUMENTS,
      evaluate: (args) => Math.min(...args),
    },
  ],
  [
    "max",
    {
      minArgs: 2,
      maxArgs: MAX_FUNCTION_ARGUMENTS,
      evaluate: (args) => Math.max(...args),
    },
  ],
]);

export class ExpressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExpressionError";
  }
}

export type CompileExpressionOptions = {
  /** Variable names allowed in the expression. Defaults to `["x"]`. */
  variables?: readonly string[];
};

export type CompiledExpression = {
  source: string;
  variables: readonly string[];
  /**
   * Evaluate with one finite number for each variable the expression actually
   * references, keyed by its normalized (lowercase) name. Unused declared
   * variables do not need values.
   */
  evaluate: (values?: Readonly<Record<string, number>>) => number;
};

export type ParsedExpression = {
  source: string;
  variables: readonly string[];
  root: ExpressionNode;
};

type Operator = "+" | "-" | "*" | "/" | "^";

type Token =
  | { type: "number"; value: number }
  | { type: "identifier"; name: string }
  | { type: "operator"; operator: Operator }
  | { type: "left-paren" }
  | { type: "right-paren" }
  | { type: "comma" }
  | { type: "end" };

/**
 * Parsed syntax tree. Exported so deterministic analyzers, such as the physics
 * dimension checker, can reuse the one parser instead of writing a second one.
 * Evaluation still goes through `evaluateExpressionNode`.
 */
export type ExpressionNode =
  | { type: "number"; value: number }
  | { type: "variable"; name: string }
  | { type: "unary"; operator: "-"; operand: ExpressionNode }
  | {
      type: "binary";
      operator: Operator;
      left: ExpressionNode;
      right: ExpressionNode;
    }
  | { type: "call"; name: string; args: ExpressionNode[] };

type ParseState = {
  tokens: Token[];
  index: number;
  variables: ReadonlySet<string>;
};

const END_TOKEN: Token = { type: "end" };

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= "0" && char <= "9";
}

function isIdentifierStart(char: string): boolean {
  return (char >= "a" && char <= "z") || (char >= "A" && char <= "Z") || char === "_";
}

function isIdentifierPart(char: string | undefined): boolean {
  return char !== undefined && (isIdentifierStart(char) || isDigit(char));
}

function displayName(name: string): string {
  return name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH)}…` : name;
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  function push(token: Token) {
    if (tokens.length >= MAX_EXPRESSION_TOKENS) {
      throw new ExpressionError("The expression is too complex.");
    }
    tokens.push(token);
  }

  while (index < source.length) {
    const char = source[index];

    if (char === undefined) break;
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (isDigit(char) || (char === "." && isDigit(source[index + 1]))) {
      const start = index;

      while (isDigit(source[index])) index += 1;
      if (source[index] === ".") {
        index += 1;
        while (isDigit(source[index])) index += 1;
      }

      if (source[index] === "e" || source[index] === "E") {
        let exponentIndex = index + 1;
        if (source[exponentIndex] === "+" || source[exponentIndex] === "-") {
          exponentIndex += 1;
        }

        const exponentDigitsStart = exponentIndex;
        while (isDigit(source[exponentIndex])) exponentIndex += 1;

        // Only consume the exponent marker when it is followed by digits. A
        // lone `e` stays an identifier, so `2e` means `2 * e`.
        if (exponentIndex > exponentDigitsStart) index = exponentIndex;
      }

      if (source[index] === ".") {
        throw new ExpressionError("Invalid number.");
      }

      const value = Number(source.slice(start, index));
      if (!Number.isFinite(value)) {
        throw new ExpressionError("Number is outside the supported range.");
      }

      push({ type: "number", value });
      continue;
    }

    if (isIdentifierStart(char)) {
      const start = index;
      while (isIdentifierPart(source[index])) index += 1;
      push({ type: "identifier", name: source.slice(start, index).toLowerCase() });
      continue;
    }

    switch (char) {
      case "+":
      case "-":
      case "*":
      case "/":
      case "^":
        index += 1;
        push({ type: "operator", operator: char });
        continue;
      case "(":
        index += 1;
        push({ type: "left-paren" });
        continue;
      case ")":
        index += 1;
        push({ type: "right-paren" });
        continue;
      case ",":
        index += 1;
        push({ type: "comma" });
        continue;
      default:
        throw new ExpressionError("Unexpected character in expression.");
    }
  }

  // The end marker is internal and must not count against the source-token
  // limit, so exactly MAX_EXPRESSION_TOKENS input tokens are accepted.
  tokens.push({ type: "end" });
  return tokens;
}

function peek(state: ParseState): Token {
  return state.tokens[state.index] ?? END_TOKEN;
}

function advance(state: ParseState): Token {
  const token = peek(state);
  if (token.type !== "end") state.index += 1;
  return token;
}

function checkDepth(depth: number) {
  if (depth > MAX_EXPRESSION_DEPTH) {
    throw new ExpressionError("Expression is nested too deeply.");
  }
}

function formatArgumentCount(count: number): string {
  return count === 1 ? "1 argument" : `${count} arguments`;
}

function arityError(name: string, definition: FunctionDefinition): ExpressionError {
  if (definition.minArgs === definition.maxArgs) {
    return new ExpressionError(`${name} expects ${formatArgumentCount(definition.minArgs)}.`);
  }

  return new ExpressionError(
    `${name} expects between ${definition.minArgs} and ${definition.maxArgs} arguments.`,
  );
}

function expectRightParen(state: ParseState, message: string) {
  if (peek(state).type !== "right-paren") {
    throw new ExpressionError(message);
  }
  advance(state);
}

function parseFunctionCall(
  state: ParseState,
  name: string,
  definition: FunctionDefinition,
  depth: number,
): ExpressionNode {
  if (peek(state).type !== "left-paren") {
    throw new ExpressionError(`${name} needs parentheses, for example ${name}(x).`);
  }
  advance(state);

  const args: ExpressionNode[] = [];
  if (peek(state).type !== "right-paren") {
    args.push(parseExpression(state, depth + 1));

    while (peek(state).type === "comma") {
      advance(state);
      if (args.length >= MAX_FUNCTION_ARGUMENTS) {
        throw new ExpressionError(
          `A function can take at most ${MAX_FUNCTION_ARGUMENTS} arguments.`,
        );
      }
      args.push(parseExpression(state, depth + 1));
    }
  }

  expectRightParen(state, "Expected ')' after function arguments.");

  if (args.length < definition.minArgs || args.length > definition.maxArgs) {
    throw arityError(name, definition);
  }

  return { type: "call", name, args };
}

function parsePrimary(state: ParseState, depth: number): ExpressionNode {
  const token = peek(state);

  if (token.type === "number") {
    advance(state);
    return { type: "number", value: token.value };
  }

  if (token.type === "left-paren") {
    advance(state);
    const node = parseExpression(state, depth + 1);
    expectRightParen(state, "Expected ')' after expression.");
    return node;
  }

  if (token.type === "identifier") {
    advance(state);

    const definition = FUNCTIONS.get(token.name);
    if (definition) {
      return parseFunctionCall(state, token.name, definition, depth);
    }

    const constant = CONSTANTS.get(token.name);
    if (constant !== undefined) {
      return { type: "number", value: constant };
    }

    if (state.variables.has(token.name)) {
      return { type: "variable", name: token.name };
    }

    if (peek(state).type === "left-paren") {
      throw new ExpressionError(`Unknown function: ${displayName(token.name)}.`);
    }

    throw new ExpressionError(`Unknown variable: ${displayName(token.name)}.`);
  }

  if (token.type === "end") {
    throw new ExpressionError("Unexpected end of expression.");
  }

  throw new ExpressionError("Unexpected token in expression.");
}

function parsePower(state: ParseState, depth: number): ExpressionNode {
  const left = parsePrimary(state, depth);
  const token = peek(state);

  if (token.type === "operator" && token.operator === "^") {
    advance(state);
    // Right-associative: 2^3^2 is 2^(3^2). A unary exponent is allowed, so
    // 2^-3 parses as 2^(-3).
    return {
      type: "binary",
      operator: "^",
      left,
      right: parseUnary(state, depth + 1),
    };
  }

  return left;
}

function parseUnary(state: ParseState, depth: number): ExpressionNode {
  checkDepth(depth);
  const token = peek(state);

  if (token.type === "operator" && (token.operator === "+" || token.operator === "-")) {
    advance(state);
    const operand = parseUnary(state, depth + 1);

    return token.operator === "-" ? { type: "unary", operator: "-", operand } : operand;
  }

  return parsePower(state, depth);
}

function parseTerm(state: ParseState, depth: number): ExpressionNode {
  let node = parseUnary(state, depth);

  while (true) {
    const token = peek(state);

    if (token.type === "operator" && (token.operator === "*" || token.operator === "/")) {
      advance(state);
      node = {
        type: "binary",
        operator: token.operator,
        left: node,
        right: parseUnary(state, depth),
      };
      continue;
    }

    // Implicit multiplication: 2x, 2(x + 1), (x + 1)(x - 1), and x(x + 1).
    // A number never starts an implicit product, so `1 2` stays an error.
    if (token.type === "identifier" || token.type === "left-paren") {
      node = {
        type: "binary",
        operator: "*",
        left: node,
        right: parseUnary(state, depth),
      };
      continue;
    }

    return node;
  }
}

function parseExpression(state: ParseState, depth: number): ExpressionNode {
  checkDepth(depth);
  let node = parseTerm(state, depth);

  while (true) {
    const token = peek(state);
    if (token.type !== "operator" || (token.operator !== "+" && token.operator !== "-")) {
      break;
    }

    advance(state);
    node = {
      type: "binary",
      operator: token.operator,
      left: node,
      right: parseTerm(state, depth),
    };
  }

  return node;
}

function parseTokens(tokens: Token[], variables: ReadonlySet<string>): ExpressionNode {
  const state: ParseState = { tokens, index: 0, variables };
  const node = parseExpression(state, 0);

  if (peek(state).type !== "end") {
    throw new ExpressionError("Unexpected token after expression.");
  }

  return node;
}

function finiteResult(value: number): number {
  if (!Number.isFinite(value)) {
    throw new ExpressionError("The result is not a finite number.");
  }
  return value;
}

/**
 * Evaluate a parsed node with supplied variable values. Exported so analyzers
 * can evaluate constant subexpressions, such as a dimension exponent, without
 * reimplementing arithmetic.
 */
export function evaluateExpressionNode(
  node: ExpressionNode,
  values: Readonly<Record<string, number>> = {},
): number {
  return finiteResult(evaluateNode(node, values));
}

function evaluateNode(node: ExpressionNode, values: Readonly<Record<string, number>>): number {
  switch (node.type) {
    case "number":
      return node.value;

    case "variable": {
      const value = values[node.name];
      if (
        !Object.hasOwn(values, node.name) ||
        typeof value !== "number" ||
        !Number.isFinite(value)
      ) {
        throw new ExpressionError(`Missing or invalid value for variable ${node.name}.`);
      }
      return value;
    }

    case "unary":
      return -evaluateNode(node.operand, values);

    case "binary": {
      const left = evaluateNode(node.left, values);
      const right = evaluateNode(node.right, values);

      switch (node.operator) {
        case "+":
          return finiteResult(left + right);
        case "-":
          return finiteResult(left - right);
        case "*":
          return finiteResult(left * right);
        case "/":
          if (right === 0) {
            throw new ExpressionError("Division by zero.");
          }
          return finiteResult(left / right);
        case "^":
          return finiteResult(Math.pow(left, right));
      }
    }

    case "call": {
      const definition = FUNCTIONS.get(node.name);
      if (!definition) {
        throw new ExpressionError(`Unknown function: ${displayName(node.name)}.`);
      }

      const args = node.args.map((argument) => evaluateNode(argument, values));
      return finiteResult(definition.evaluate(args));
    }
  }
}

/**
 * Names a variable may not use. Constants and functions share the identifier
 * namespace, and `log` is reserved because its base is ambiguous. Exported so
 * every deterministic check rejects the same names before evaluation.
 */
export function isReservedVariableName(name: string): boolean {
  return name === "log" || CONSTANTS.has(name) || FUNCTIONS.has(name);
}

function normalizeVariables(variables: readonly string[]): readonly string[] {
  if (variables.length > MAX_EXPRESSION_VARIABLES) {
    throw new ExpressionError(`At most ${MAX_EXPRESSION_VARIABLES} variables are supported.`);
  }

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const variable of variables) {
    const trimmedName = variable.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmedName)) {
      throw new ExpressionError(`Invalid variable name: ${displayName(variable)}.`);
    }

    const name = trimmedName.toLowerCase();
    if (isReservedVariableName(name)) {
      throw new ExpressionError(`Variable name "${name}" is reserved.`);
    }
    if (seen.has(name)) {
      throw new ExpressionError(`Duplicate variable name: ${name}.`);
    }

    seen.add(name);
    normalized.push(name);
  }

  return normalized;
}

/**
 * Parse a restricted expression into its syntax tree. This is the single
 * parser; `compileExpression` and deterministic analyzers both build on it.
 */
export function parseExpressionTree(
  source: string,
  options: CompileExpressionOptions = {},
): ParsedExpression {
  if (source.length > MAX_EXPRESSION_LENGTH) {
    throw new ExpressionError(
      `The expression is too long. Use at most ${MAX_EXPRESSION_LENGTH} characters.`,
    );
  }

  const trimmed = source.trim();
  if (trimmed.length === 0) {
    throw new ExpressionError("Enter a mathematical expression.");
  }

  const variables = normalizeVariables(options.variables ?? DEFAULT_VARIABLES);
  const tokens = tokenize(trimmed);
  const root = parseTokens(tokens, new Set(variables));

  return { source: trimmed, variables, root };
}

/**
 * Compile a restricted expression once, then evaluate it with different
 * variable values. Throws `ExpressionError` for invalid syntax, unsupported
 * identifiers, limit violations, and non-finite results.
 */
export function compileExpression(
  source: string,
  options: CompileExpressionOptions = {},
): CompiledExpression {
  const { root, variables, source: trimmed } = parseExpressionTree(source, options);

  return {
    source: trimmed,
    variables,
    evaluate(values = {}) {
      return finiteResult(evaluateNode(root, values));
    },
  };
}
