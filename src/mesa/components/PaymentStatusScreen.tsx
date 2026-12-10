import { useState } from 'react'
import { AlertTriangle, Banknote, Loader2, Nfc, Smartphone } from 'lucide-react'
import { formatCHF } from '@shared/format'
import { useLanguage } from '../i18n/LanguageContext'
import ReceiptQr from './ReceiptQr'

interface Props {
  status: 'awaiting_tap' | 'awaiting_twint_reader' | 'awaiting_cash' | 'awaiting_twint' | 'confirming' | 'failed' | 'cash_timeout' | 'twint_timeout'
  onRetry?: () => void
  onBack?: () => void
  /** Só nas telas de espera de dinheiro/Twint — cliente desiste do pedido. */
  onCancel?: () => void
  /** Só nas telas de espera de dinheiro/Twint — cliente quer pagar de outro
   * jeito, sem perder os itens já escolhidos. */
  onChangePaymentMethod?: () => void
  /** Só nas telas de Twint e dinheiro — valor total (com gorjeta) que o cliente deve pagar. */
  amount?: number | null
}

// Conteúdo do QR do adesivo TWINT da loja ("The Forest Açaí"), lido do próprio
// adesivo. É um código fixo: o cliente digita o valor no app, e a equipe
// confere o recebimento. Se o adesivo for trocado, atualizar aqui.
const TWINT_QR_URL =
  'https://www.twint.ch/info-qr-code/?sbsQrCode=02%3A64d38cac3e6d4b1686742ef5ac813bca%233bec43983fb681da8a92e6e0f9e7725fbb021cce%23'

/**
 * Ações da tela de espera: trocar forma de pagamento (direto, sem
 * confirmação — o cliente não perde nada, só volta a escolher) e cancelar,
 * com uma confirmação inline pra pedir de novo evitar que um toque
 * acidental jogue fora um pedido que a equipe já pode estar preparando para
 * receber o pagamento.
 */
function PaymentActions({
  onCancel,
  onChangePaymentMethod,
}: {
  onCancel: () => void
  onChangePaymentMethod: () => void
}) {
  const { t } = useLanguage()
  const [confirmingCancel, setConfirmingCancel] = useState(false)

  if (confirmingCancel) {
    return (
      <div className="payment-status__cancel-confirm">
        <p>{t('cancelOrderConfirmTitle')}</p>
        <p className="payment-status__cancel-confirm-hint">{t('cancelOrderConfirmBody')}</p>
        <div className="confirmation-screen__actions">
          <button className="btn btn-danger" onClick={onCancel}>
            {t('cancelOrderConfirmYes')}
          </button>
          <button className="btn btn-outline" onClick={() => setConfirmingCancel(false)}>
            {t('cancelOrderConfirmNo')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="payment-status__actions">
      <button className="payment-status__change-link" onClick={onChangePaymentMethod}>
        {t('changePaymentMethodButton')}
      </button>
      <button className="payment-status__cancel-link" onClick={() => setConfirmingCancel(true)}>
        {t('cancelOrderButton')}
      </button>
    </div>
  )
}

export default function PaymentStatusScreen({ status, onRetry, onBack, onCancel, onChangePaymentMethod, amount }: Props) {
  const { t } = useLanguage()

  if (status === 'awaiting_tap') {
    return (
      <div className="confirmation-screen">
        <div className="confirmation-screen__icon confirmation-screen__icon--pending confirmation-screen__icon--waves">
          <Nfc size={44} strokeWidth={2.5} />
        </div>
        <h1>{t('awaitingTapTitle')}</h1>
        <p>{t('awaitingTapBody')}</p>
      </div>
    )
  }

  // TWINT na maquininha: o QR com o valor aparece na tela da Solo, e a
  // confirmação chega sozinha, como no cartão.
  if (status === 'awaiting_twint_reader') {
    return (
      <div className="confirmation-screen">
        <div className="confirmation-screen__icon confirmation-screen__icon--twint confirmation-screen__icon--waves">
          <Smartphone size={44} strokeWidth={2.5} />
        </div>
        <h1>{t('awaitingTwintReaderTitle')}</h1>
        <p>{t('awaitingTwintReaderBody')}</p>
      </div>
    )
  }

  if (status === 'awaiting_cash') {
    return (
      <div className="confirmation-screen">
        <div className="confirmation-screen__icon confirmation-screen__icon--pending confirmation-screen__icon--waves">
          <Banknote size={44} strokeWidth={2.5} />
        </div>
        <h1>{t('awaitingCashTitle')}</h1>
        <p>{t('awaitingCashBody')}</p>
        {typeof amount === 'number' && (
          <div className="payment-status__payment-amount">
            <span className="payment-status__twint-phone-label">{t('amountToPayLabel')}</span>
            <strong className="payment-status__payment-amount-value">{formatCHF(amount)}</strong>
          </div>
        )}
        {onCancel && onChangePaymentMethod && (
          <PaymentActions onCancel={onCancel} onChangePaymentMethod={onChangePaymentMethod} />
        )}
      </div>
    )
  }

  if (status === 'awaiting_twint') {
    return (
      <div className="confirmation-screen">
        <div className="confirmation-screen__icon confirmation-screen__icon--twint confirmation-screen__icon--waves">
          <Smartphone size={44} strokeWidth={2.5} />
        </div>
        <h1>{t('awaitingTwintTitle')}</h1>
        <p>{t('awaitingTwintBody')}</p>
        {typeof amount === 'number' && (
          <div className="payment-status__payment-amount">
            <span className="payment-status__twint-phone-label">{t('amountToPayLabel')}</span>
            <strong className="payment-status__payment-amount-value">{formatCHF(amount)}</strong>
          </div>
        )}
        <div className="payment-status__twint-qr">
          <ReceiptQr url={TWINT_QR_URL} size={300} label="TWINT QR code" />
          <strong>The Forest Açaí · TWINT</strong>
        </div>
        {onCancel && onChangePaymentMethod && (
          <PaymentActions onCancel={onCancel} onChangePaymentMethod={onChangePaymentMethod} />
        )}
      </div>
    )
  }

  if (status === 'twint_timeout') {
    return (
      <div className="confirmation-screen">
        <div className="confirmation-screen__icon confirmation-screen__icon--error">
          <AlertTriangle size={44} strokeWidth={3} />
        </div>
        <h1>{t('twintTimeoutTitle')}</h1>
        <p>{t('twintTimeoutBody')}</p>
        <div className="confirmation-screen__actions">
          <button className="btn btn-primary" onClick={onRetry}>
            {t('retryButton')}
          </button>
          <button className="btn btn-outline" onClick={onBack}>
            {t('backToMenuButton')}
          </button>
        </div>
      </div>
    )
  }

  if (status === 'confirming') {
    return (
      <div className="confirmation-screen">
        <div className="confirmation-screen__icon confirmation-screen__icon--pending">
          <Loader2 size={44} strokeWidth={3} className="spin" />
        </div>
        <h1>{t('confirmingPayment')}</h1>
      </div>
    )
  }

  if (status === 'cash_timeout') {
    return (
      <div className="confirmation-screen">
        <div className="confirmation-screen__icon confirmation-screen__icon--error">
          <AlertTriangle size={44} strokeWidth={3} />
        </div>
        <h1>{t('cashTimeoutTitle')}</h1>
        <p>{t('cashTimeoutBody')}</p>
        <div className="confirmation-screen__actions">
          <button className="btn btn-primary" onClick={onRetry}>
            {t('retryButton')}
          </button>
          <button className="btn btn-outline" onClick={onBack}>
            {t('backToMenuButton')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="confirmation-screen">
      <div className="confirmation-screen__icon confirmation-screen__icon--error">
        <AlertTriangle size={44} strokeWidth={3} />
      </div>
      <h1>{t('paymentFailedTitle')}</h1>
      <p>{t('paymentFailedBody')}</p>
      <div className="confirmation-screen__actions">
        <button className="btn btn-primary" onClick={onRetry}>
          {t('retryButton')}
        </button>
        <button className="btn btn-outline" onClick={onBack}>
          {t('backToMenuButton')}
        </button>
      </div>
    </div>
  )
}
