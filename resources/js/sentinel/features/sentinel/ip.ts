const documentationIpPattern = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.(\d{1,3})$/;

export function isDocumentationIp(value: string) {
    const match = documentationIpPattern.exec(value.trim());
    if (!match) return false;
    const lastOctet = Number(match[2]);
    return Number.isInteger(lastOctet) && lastOctet >= 0 && lastOctet <= 255;
}
