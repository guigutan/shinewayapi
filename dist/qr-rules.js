export const qrOperators = [
    'LENGTH_EQUALS', 'LENGTH_RANGE', 'BYTE_LENGTH_EQUALS',
    'STARTS_WITH', 'ENDS_WITH', 'CONTAINS', 'NOT_CONTAINS',
    'SEGMENT_EQUALS', 'SEGMENT_NOT_EQUALS', 'SEGMENT_CONTAINS',
    'SEGMENT_IN_LIST', 'SEGMENT_FORMAT', 'SEGMENT_REGEX',
    'SEGMENT_CHARSET', 'SEGMENT_NUMERIC_RANGE', 'SEGMENT_DATE',
    'SEGMENT_PRODUCT_ATTRIBUTE', 'SEGMENTS_EQUAL', 'LUHN', 'UNIQUE',
];
const segment = (value, start = 0, length = 0) => {
    if (start < 1 || length < 1 || start - 1 + length > value.length)
        throw new RangeError('段位超出二维码长度');
    return value.slice(start - 1, start - 1 + length);
};
const formatMatches = (value, format) => {
    if (value.length !== format.length)
        return false;
    return [...format].every((token, index) => {
        const character = value[index] ?? '';
        if (token === '9')
            return /^[0-9]$/.test(character);
        if (token === 'A')
            return /^[A-Z]$/.test(character);
        if (token === 'a')
            return /^[a-z]$/.test(character);
        if (token === 'L')
            return /^[A-Za-z]$/.test(character);
        if (token === 'X')
            return /^[A-Za-z0-9]$/.test(character);
        if (token === '*')
            return true;
        return character === token;
    });
};
const isValidDate = (value, format) => {
    let year, month, day;
    if (format === 'yyyyMMdd' && /^\d{8}$/.test(value)) {
        year = Number(value.slice(0, 4));
        month = Number(value.slice(4, 6));
        day = Number(value.slice(6, 8));
    }
    else if (format === 'yyMMdd' && /^\d{6}$/.test(value)) {
        year = 2000 + Number(value.slice(0, 2));
        month = Number(value.slice(2, 4));
        day = Number(value.slice(4, 6));
    }
    else
        return false;
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
const luhnValid = (value) => {
    if (!/^\d+$/.test(value))
        return false;
    let sum = 0;
    let double = false;
    for (let index = value.length - 1; index >= 0; index -= 1) {
        let digit = Number(value[index]);
        if (double) {
            digit *= 2;
            if (digit > 9)
                digit -= 9;
        }
        sum += digit;
        double = !double;
    }
    return sum % 10 === 0;
};
const productAttribute = (product, name) => {
    if (name === 'ProductCodeSuffix4')
        return product.ProductCode.slice(-4);
    const value = product[name];
    return value == null ? '' : String(value);
};
export const parseRuleConfig = (value) => {
    if (typeof value === 'string')
        return JSON.parse(value);
    return value;
};
export const evaluateQrRule = (rawCode, product, config) => {
    const code = config.trim ? rawCode.trim() : rawCode;
    let uniqueScope = null;
    const conditions = config.conditions.map((condition) => {
        let actual = code;
        let expected = condition.value ?? '';
        let passed = false;
        try {
            const compare = (left, right) => condition.ignoreCase
                ? left.localeCompare(right, undefined, { sensitivity: 'accent' }) === 0
                : left === right;
            switch (condition.operator) {
                case 'LENGTH_EQUALS':
                    actual = String(code.length);
                    expected = String(condition.length ?? 0);
                    passed = code.length === condition.length;
                    break;
                case 'LENGTH_RANGE':
                    actual = String(code.length);
                    expected = `${condition.min ?? 0}～${condition.max ?? 0}`;
                    passed = code.length >= (condition.min ?? 0) && code.length <= (condition.max ?? 0);
                    break;
                case 'BYTE_LENGTH_EQUALS':
                    actual = String(Buffer.byteLength(code, 'utf8'));
                    expected = String(condition.length ?? 0);
                    passed = Buffer.byteLength(code, 'utf8') === condition.length;
                    break;
                case 'STARTS_WITH':
                    passed = condition.ignoreCase ? code.toLowerCase().startsWith(expected.toLowerCase()) : code.startsWith(expected);
                    break;
                case 'ENDS_WITH':
                    passed = condition.ignoreCase ? code.toLowerCase().endsWith(expected.toLowerCase()) : code.endsWith(expected);
                    break;
                case 'CONTAINS':
                    passed = condition.ignoreCase ? code.toLowerCase().includes(expected.toLowerCase()) : code.includes(expected);
                    break;
                case 'NOT_CONTAINS':
                    passed = condition.ignoreCase ? !code.toLowerCase().includes(expected.toLowerCase()) : !code.includes(expected);
                    break;
                case 'SEGMENT_EQUALS':
                    actual = segment(code, condition.start, condition.length);
                    passed = compare(actual, expected);
                    break;
                case 'SEGMENT_NOT_EQUALS':
                    actual = segment(code, condition.start, condition.length);
                    passed = !compare(actual, expected);
                    break;
                case 'SEGMENT_CONTAINS':
                    actual = segment(code, condition.start, condition.length);
                    passed = condition.ignoreCase ? actual.toLowerCase().includes(expected.toLowerCase()) : actual.includes(expected);
                    break;
                case 'SEGMENT_IN_LIST':
                    actual = segment(code, condition.start, condition.length);
                    {
                        const list = expected.split(/[\n,;]/).map(item => item.trim()).filter(Boolean);
                        passed = list.some(item => compare(actual, item));
                        expected = list.join('、');
                    }
                    break;
                case 'SEGMENT_FORMAT':
                    actual = segment(code, condition.start, condition.length);
                    passed = formatMatches(actual, expected);
                    break;
                case 'SEGMENT_REGEX':
                    actual = segment(code, condition.start, condition.length);
                    passed = new RegExp(expected, condition.ignoreCase ? 'i' : '').test(actual);
                    break;
                case 'SEGMENT_CHARSET':
                    actual = segment(code, condition.start, condition.length);
                    passed = [...actual].every(character => expected.includes(character));
                    break;
                case 'SEGMENT_NUMERIC_RANGE':
                    actual = segment(code, condition.start, condition.length);
                    expected = `${condition.min ?? ''}～${condition.max ?? ''}`;
                    {
                        const numeric = Number(actual);
                        passed = Number.isFinite(numeric) && (condition.min == null || numeric >= condition.min) && (condition.max == null || numeric <= condition.max);
                    }
                    break;
                case 'SEGMENT_DATE':
                    actual = segment(code, condition.start, condition.length);
                    passed = isValidDate(actual, expected);
                    break;
                case 'SEGMENT_PRODUCT_ATTRIBUTE':
                    actual = segment(code, condition.start, condition.length);
                    expected = productAttribute(product, condition.attributeName ?? 'ProductCode');
                    passed = compare(actual, expected);
                    break;
                case 'SEGMENTS_EQUAL':
                    actual = segment(code, condition.start, condition.length);
                    expected = segment(code, condition.otherStart, condition.otherLength);
                    passed = compare(actual, expected);
                    break;
                case 'LUHN':
                    actual = condition.start ? segment(code, condition.start, condition.length) : code;
                    expected = 'Luhn 校验通过';
                    passed = luhnValid(actual);
                    break;
                case 'UNIQUE':
                    uniqueScope = ['GLOBAL', 'PRODUCT', 'STATION'].includes(expected) ? expected : 'GLOBAL';
                    actual = '等待服务器原子校验';
                    expected = `${uniqueScope} 范围内未使用`;
                    passed = true;
                    break;
            }
            if (condition.negate)
                passed = !passed;
        }
        catch (error) {
            actual = error instanceof Error ? error.message : '规则执行失败';
            passed = false;
        }
        return { id: condition.id, name: condition.name, operator: condition.operator, passed, actual, expected, message: passed ? '通过' : condition.errorMessage };
    });
    const passed = config.matchMode === 'ANY' ? conditions.some(item => item.passed) : conditions.every(item => item.passed);
    return { passed, normalizedCode: code, summary: passed ? '检验合格' : conditions.find(item => !item.passed)?.message ?? '二维码不符合规则', conditions, uniqueScope };
};
//# sourceMappingURL=qr-rules.js.map