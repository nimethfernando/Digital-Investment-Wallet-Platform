"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.partnersService = exports.ensurePartnersTable = exports.SHOW_PARTNERS_SETTING_KEY = void 0;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../lib/prisma");
const cms_service_1 = require("./cms.service");
exports.SHOW_PARTNERS_SETTING_KEY = 'show_partners_section';
let partnersTableReady = null;
const ensurePartnersTable = async () => {
    if (!partnersTableReady) {
        partnersTableReady = prisma_1.prisma
            .$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS \`diw_partners\` (
          \`id\` VARCHAR(64) NOT NULL PRIMARY KEY,
          \`name\` VARCHAR(160) NOT NULL,
          \`logoUrl\` VARCHAR(500) NOT NULL,
          \`websiteUrl\` VARCHAR(500) NULL,
          \`category\` VARCHAR(100) NULL,
          \`sortOrder\` INT NOT NULL DEFAULT 0,
          \`isActive\` TINYINT(1) NOT NULL DEFAULT 1,
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
        ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)
            .then(() => undefined)
            .catch((err) => {
            partnersTableReady = null;
            throw err;
        });
    }
    return partnersTableReady;
};
exports.ensurePartnersTable = ensurePartnersTable;
function sanitizeWebsiteUrl(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed)
        return null;
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
            return null;
        return parsed.toString().slice(0, 500);
    }
    catch {
        return null;
    }
}
function sanitizeLogoUrl(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) {
        throw new Error('Partner logo URL or uploaded image is required.');
    }
    if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/images/')) {
        return trimmed.slice(0, 500);
    }
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw new Error('Partner logo URL must use http://, https://, or an uploaded asset.');
        }
        return parsed.toString().slice(0, 500);
    }
    catch {
        throw new Error('Invalid partner logo URL.');
    }
}
function mapPartnerRow(row) {
    return {
        id: String(row.id),
        name: String(row.name || ''),
        logoUrl: String(row.logoUrl || ''),
        websiteUrl: row.websiteUrl ? String(row.websiteUrl) : null,
        category: row.category ? String(row.category) : null,
        sortOrder: Number(row.sortOrder ?? 0),
        isActive: row.isActive === true || row.isActive === 1 || row.isActive === '1',
        createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
        updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
    };
}
class PartnersService {
    async isSectionVisible() {
        const row = await prisma_1.prisma.cmsSetting.findUnique({
            where: { key: exports.SHOW_PARTNERS_SETTING_KEY },
            select: { value: true },
        });
        return String(row?.value || 'false') === 'true';
    }
    async setSectionVisible(enabled) {
        await cms_service_1.cmsService.updateSetting(exports.SHOW_PARTNERS_SETTING_KEY, enabled ? 'true' : 'false', 'BRANDING');
        return enabled;
    }
    async listAdminPartners() {
        await (0, exports.ensurePartnersTable)();
        const [enabled, rows] = await Promise.all([
            this.isSectionVisible(),
            prisma_1.prisma.$queryRawUnsafe(`SELECT id, name, logoUrl, websiteUrl, category, sortOrder, isActive, createdAt, updatedAt
         FROM \`diw_partners\`
         ORDER BY \`sortOrder\` ASC, \`createdAt\` ASC`),
        ]);
        return {
            enabled,
            partners: (Array.isArray(rows) ? rows : []).map(mapPartnerRow),
        };
    }
    async listPublicPartners() {
        await (0, exports.ensurePartnersTable)();
        const enabled = await this.isSectionVisible();
        if (!enabled) {
            return { enabled: false, partners: [] };
        }
        const rows = await prisma_1.prisma.$queryRawUnsafe(`SELECT id, name, logoUrl, websiteUrl, category, sortOrder, isActive, createdAt, updatedAt
       FROM \`diw_partners\`
       WHERE \`isActive\` = 1
       ORDER BY \`sortOrder\` ASC, \`createdAt\` ASC`);
        return {
            enabled: true,
            partners: (Array.isArray(rows) ? rows : []).map(mapPartnerRow),
        };
    }
    async getNextSortOrder() {
        const res = await prisma_1.prisma.$queryRawUnsafe(`SELECT MAX(\`sortOrder\`) AS maxOrder FROM \`diw_partners\``);
        const currentMax = Number(res?.[0]?.maxOrder ?? -1);
        return Number.isFinite(currentMax) ? currentMax + 1 : 0;
    }
    async createPartner(input) {
        await (0, exports.ensurePartnersTable)();
        const cleanName = String(input.name || '').trim().slice(0, 160);
        if (cleanName.length < 1) {
            throw new Error('Partner name is required.');
        }
        const cleanLogoUrl = sanitizeLogoUrl(input.logoUrl);
        const cleanWebsiteUrl = sanitizeWebsiteUrl(input.websiteUrl);
        const cleanCategory = String(input.category || '').trim().slice(0, 100) || null;
        const sortOrder = typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)
            ? Math.round(input.sortOrder)
            : await this.getNextSortOrder();
        const isActive = input.isActive !== false ? 1 : 0;
        const id = crypto_1.default.randomUUID();
        await prisma_1.prisma.$executeRawUnsafe(`INSERT INTO \`diw_partners\`
       (\`id\`, \`name\`, \`logoUrl\`, \`websiteUrl\`, \`category\`, \`sortOrder\`, \`isActive\`, \`createdAt\`, \`updatedAt\`)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(3), NOW(3))`, id, cleanName, cleanLogoUrl, cleanWebsiteUrl, cleanCategory, sortOrder, isActive);
        const created = await prisma_1.prisma.$queryRawUnsafe(`SELECT id, name, logoUrl, websiteUrl, category, sortOrder, isActive, createdAt, updatedAt
       FROM \`diw_partners\` WHERE \`id\` = ? LIMIT 1`, id);
        return mapPartnerRow(created[0]);
    }
    async createPartnersBulk(items) {
        await (0, exports.ensurePartnersTable)();
        if (!Array.isArray(items) || items.length === 0) {
            throw new Error('At least one partner entry is required.');
        }
        let nextOrder = await this.getNextSortOrder();
        const created = [];
        for (const item of items.slice(0, 60)) {
            const sortOrder = typeof item.sortOrder === 'number' && Number.isFinite(item.sortOrder)
                ? Math.round(item.sortOrder)
                : nextOrder++;
            const row = await this.createPartner({ ...item, sortOrder });
            created.push(row);
        }
        return created;
    }
    async updatePartner(id, input) {
        await (0, exports.ensurePartnersTable)();
        const existingRows = await prisma_1.prisma.$queryRawUnsafe(`SELECT id, name, logoUrl, websiteUrl, category, sortOrder, isActive, createdAt, updatedAt
       FROM \`diw_partners\` WHERE \`id\` = ? LIMIT 1`, id);
        if (!existingRows?.length) {
            throw new Error('Partner not found.');
        }
        const existing = mapPartnerRow(existingRows[0]);
        const name = input.name !== undefined ? String(input.name || '').trim().slice(0, 160) : existing.name;
        if (!name)
            throw new Error('Partner name cannot be empty.');
        const logoUrl = input.logoUrl !== undefined ? sanitizeLogoUrl(input.logoUrl) : existing.logoUrl;
        const websiteUrl = input.websiteUrl !== undefined ? sanitizeWebsiteUrl(input.websiteUrl) : existing.websiteUrl;
        const category = input.category !== undefined
            ? String(input.category || '').trim().slice(0, 100) || null
            : existing.category;
        const sortOrder = input.sortOrder !== undefined && Number.isFinite(Number(input.sortOrder))
            ? Math.round(Number(input.sortOrder))
            : existing.sortOrder;
        const isActive = input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.isActive ? 1 : 0;
        await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_partners\`
       SET \`name\` = ?, \`logoUrl\` = ?, \`websiteUrl\` = ?, \`category\` = ?, \`sortOrder\` = ?, \`isActive\` = ?, \`updatedAt\` = NOW(3)
       WHERE \`id\` = ?`, name, logoUrl, websiteUrl, category, sortOrder, isActive, id);
        const updatedRows = await prisma_1.prisma.$queryRawUnsafe(`SELECT id, name, logoUrl, websiteUrl, category, sortOrder, isActive, createdAt, updatedAt
       FROM \`diw_partners\` WHERE \`id\` = ? LIMIT 1`, id);
        return mapPartnerRow(updatedRows[0]);
    }
    async reorderPartners(orderedIds) {
        await (0, exports.ensurePartnersTable)();
        if (!Array.isArray(orderedIds)) {
            throw new Error('orderedIds array is required.');
        }
        for (let idx = 0; idx < orderedIds.length; idx++) {
            const id = String(orderedIds[idx] || '').trim();
            if (!id)
                continue;
            await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_partners\` SET \`sortOrder\` = ?, \`updatedAt\` = NOW(3) WHERE \`id\` = ?`, idx, id);
        }
        const { partners } = await this.listAdminPartners();
        return partners;
    }
    async deletePartner(id) {
        await (0, exports.ensurePartnersTable)();
        await prisma_1.prisma.$executeRawUnsafe(`DELETE FROM \`diw_partners\` WHERE \`id\` = ?`, id);
    }
}
exports.partnersService = new PartnersService();
