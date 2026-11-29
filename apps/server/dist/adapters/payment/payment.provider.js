"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.paymentProvider = exports.ManualAdminPaymentProvider = void 0;
class ManualAdminPaymentProvider {
    name = 'ManualAdminPaymentProvider';
    async createDepositInstructions(params) {
        switch (params.method) {
            case 'USDT_TRC20':
                return {
                    paymentMethod: 'USDT (TRC-20)',
                    depositAddressOrAccount: 'TPlatformReserveAccountTRC20Example99X',
                    networkOrBankDetails: 'TRON Network (TRC-20)',
                    recipientName: 'Avora Bank Liquidity Custody',
                    referenceCode: params.orderId,
                    instructions: [
                        'Send exact amount in USDT via TRC-20 network.',
                        'Include the reference code in transfer remarks if supported.',
                        'Upload the transaction hash and a screenshot after sending.',
                        'Admin review and ledger credit will be completed within 15-30 minutes during desk hours.'
                    ]
                };
            case 'BANK_TRANSFER':
                return {
                    paymentMethod: 'Bank Wire / SEPA / SWIFT',
                    depositAddressOrAccount: 'GE29NB0000000123456789',
                    networkOrBankDetails: 'Bank of Georgia / TBC Bank (SWIFT: BAGAGE22)',
                    recipientName: 'Avora Bank',
                    referenceCode: params.orderId,
                    instructions: [
                        `Deposit ${params.amount} ${params.currency} to the specified IBAN.`,
                        `MANDATORY: Put Reference Code "${params.orderId}" into the payment details field.`,
                        'Upload your bank payment confirmation receipt (PDF or JPG).',
                        'Funds will be credited to your wallet once cleared on our bank statement.'
                    ]
                };
            case 'CASH_OFFICE':
                return {
                    paymentMethod: 'Regional OTC Desk Settlement',
                    depositAddressOrAccount: 'Georgia Operations Desk',
                    networkOrBankDetails: 'Desk Working Hours: Mon-Fri 10:00 - 18:00 GET',
                    recipientName: 'Avora Bank OTC Settlement Desk',
                    referenceCode: params.orderId,
                    instructions: [
                        'Coordinate with our verified OTC settlement desk during operating hours.',
                        `Provide your Order Code "${params.orderId}" and valid government ID.`,
                        'Complete settlement verification with our authorized desk officer.',
                        'Your platform wallet or investment package will be credited upon desk confirmation.'
                    ]
                };
            default:
                return {
                    paymentMethod: 'Standard Bank Deposit',
                    depositAddressOrAccount: 'GE29NB0000000123456789',
                    networkOrBankDetails: 'Bank Wire',
                    recipientName: 'Avora Bank Group',
                    referenceCode: params.orderId,
                    instructions: ['Contact support or upload proof of deposit.']
                };
        }
    }
    async verifyDepositProof(reference, proofUrl) {
        return {
            verified: false,
            referenceId: reference,
            notes: 'Queued for administrative verification in operations queue.'
        };
    }
}
exports.ManualAdminPaymentProvider = ManualAdminPaymentProvider;
exports.paymentProvider = new ManualAdminPaymentProvider();
