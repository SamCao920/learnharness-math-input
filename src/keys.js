const t = (name, tex, label, dense = false) => ({
  name,
  tex,
  label: label || tex.replace(/#[0?@]/g, '\\square '),
  dense,
  style: 'template',
})
const key = (tex, name = tex, label = tex) => ({
  tex,
  name,
  label,
  style: /^[0-9.]$/.test(tex) ? 'number' : '',
})
const symbols = (str) => str.split(' ').map((x) => key('\\' + x, x))
const fn = (name) => t(name, '\\' + name + '\\left(#0\\right)', '\\' + name)
export function matrix(rows, cols, type) {
  const row = Array(+cols).fill('#?').join('&')
  return '\\begin{' + type + '}' + Array(+rows).fill(row).join('\\\\') + '\\end{' + type + '}'
}
const power = t('Power', '^{#?}', 'x^{\\square}')
const sub = t('Subscript', '_{#?}', 'x_{\\square}')
const frac = t('Fraction', '\\frac{#@}{#?}')
const sqrt = t('Square root', '\\sqrt{#0}')
const root = t('Nth root', '\\sqrt[#?]{#0}')
const abs = t('Absolute value', '\\left|#0\\right|')
const sum = t('Sum', '\\sum_{#?}^{#?}#0', '\\sum_{i=1}^n', true)
const integral = t('Definite integral', '\\int_{#?}^{#?}#0\\,\\mathrm{d}#?', '\\int_a^b')
const deriv = t('Derivative', '\\frac{\\mathrm{d}}{\\mathrm{d}#?}#0', '\\frac{d}{dx}')
const lim = t('Limit', '\\lim_{#?\\to #?}#0', '\\lim_{x\\to a}', true)
export const groups = [
  [
    'Basic',
    'x²',
    [
      frac,
      power,
      sub,
      sqrt,
      root,
      deriv,
      integral,
      sum,
      lim,
      abs,
      key('7'),
      key('8'),
      key('9'),
      key('\\div', 'Divide'),
      key('\\pi', 'Pi'),
      key('4'),
      key('5'),
      key('6'),
      key('\\times', 'Multiply'),
      key('x'),
      key('1'),
      key('2'),
      key('3'),
      key('-', 'Minus'),
      key('y'),
      key('0'),
      key('.', 'Decimal'),
      key('=', 'Equals'),
      key('+', 'Plus'),
      t('Parentheses', '\\left(#0\\right)'),
    ],
  ],
  [
    'Calculus',
    '∫',
    [
      deriv,
      t('Second derivative', '\\frac{\\mathrm{d}^2}{\\mathrm{d}#?^2}#0', '\\frac{d^2}{dx^2}'),
      t('Partial derivative', '\\frac{\\partial #0}{\\partial #?}', '\\frac{\\partial f}{\\partial x}'),
      t(
        'Mixed derivative',
        '\\frac{\\partial^2 #0}{\\partial #?\\partial #?}',
        '\\frac{\\partial^2 f}{\\partial x\\partial y}',
        true,
      ),
      t('Prime', '^{\\prime}', "f'"),
      t('Integral', '\\int #0\\,\\mathrm{d}#?', '\\int'),
      integral,
      t('Double integral', '\\iint #0\\,\\mathrm{d}#?\\,\\mathrm{d}#?', '\\iint'),
      t(
        'Triple integral',
        '\\iiint #0\\,\\mathrm{d}#?\\,\\mathrm{d}#?\\,\\mathrm{d}#?',
        '\\iiint',
        true,
      ),
      t('Contour integral', '\\oint #0\\,\\mathrm{d}#?', '\\oint'),
      sum,
      t('Product', '\\prod_{#?}^{#?}#0', '\\prod_{i=1}^n', true),
      lim,
      t('Left limit', '\\lim_{#?\\to #?^{-}}#0', '\\lim_{x\\to a^-}', true),
      t('Right limit', '\\lim_{#?\\to #?^{+}}#0', '\\lim_{x\\to a^+}', true),
      ...symbols('infty partial nabla Delta to'),
      frac,
      power,
      sub,
      sqrt,
      t('Exponential', 'e^{#0}'),
    ],
  ],
  [
    'Functions',
    'ƒ',
    [
      ...['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'arcsin', 'arccos', 'arctan', 'ln', 'log'].map(fn),
      t('Log with base', '\\log_{#?}\\left(#0\\right)', '\\log_b'),
      t('Exponential', 'e^{#0}'),
      t('Cube root', '\\sqrt[3]{#0}'),
      root,
      abs,
      t('Floor', '\\left\\lfloor #0\\right\\rfloor'),
      t('Ceiling', '\\left\\lceil #0\\right\\rceil'),
      t('Binomial', '\\binom{#0}{#?}', '\\binom{n}{k}'),
      key('!', 'Factorial'),
      t('Probability', 'P\\left(#0\\right)', 'P(A)', true),
      t('Expectation', '\\mathbb{E}\\left[#0\\right]', '\\mathbb{E}[X]', true),
      t('Variance', '\\operatorname{Var}\\left(#0\\right)', '\\operatorname{Var}', true),
      t('Mean', '\\overline{#0}', '\\bar x'),
      t('Estimate', '\\hat{#0}', '\\hat p'),
    ],
  ],
  [
    'Matrix',
    '[ ]',
    [
      t('2 by 2 matrix', matrix(2, 2, 'bmatrix'), '\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}', true),
      t('Column vector', matrix(2, 1, 'pmatrix'), '\\binom{x}{y}'),
      t('Determinant', matrix(2, 2, 'vmatrix'), '\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}', true),
      t('Row vector', matrix(1, 3, 'bmatrix'), '[a\\ b\\ c]', true),
      t('Piecewise function', matrix(2, 2, 'cases'), '\\begin{cases}a\\\\b\\end{cases}', true),
      t('Vector', '\\vec{#0}', '\\vec v'),
      t('Norm', '\\left\\lVert #0\\right\\rVert', '\\lVert v\\rVert'),
      t('Inner product', '\\left\\langle #0,#?\\right\\rangle', '\\langle u,v\\rangle', true),
      t('Transpose', '^{\\mathsf{T}}', 'A^{\\mathsf{T}}'),
      t('Inverse', '^{-1}', 'A^{-1}'),
      ...symbols('cdot times otimes oplus lambda'),
      ...symbols('cdots vdots ddots in to'),
    ],
  ],
  [
    'Symbols',
    'αβ',
    [
      ...symbols(
        'alpha beta gamma delta epsilon theta lambda mu pi rho sigma tau phi chi omega Gamma Delta Sigma Phi Omega',
      ),
    ],
  ],
  [
    'Logic',
    '≤',
    [
      ...symbols('leq geq neq approx equiv pm mp propto sim to in notin subset subseteq supset'),
      ...symbols('cup cap emptyset forall exists neg land lor Rightarrow Leftrightarrow'),
      ...['N', 'Z', 'Q', 'R', 'C'].map((x) => key('\\mathbb{' + x + '}', x + ' set')),
    ],
  ],
]
