import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BOTS_CATALOG, type ShopItemsResponse } from '@ape-acu/shared';
import { MascotJandaia } from '../src/components/MascotJandaia';
import { ScreenShell } from '../src/components/ui/ScreenShell';
import { apiClient } from '../src/services/api-client';
import { useAppStore } from '../src/state/app-store';

export default function ShopScreen() {
  const {
    authToken,
    user,
    simulatedOffline,
    purchaseShopItem,
    refreshAll,
    palette,
  } = useAppStore();
  const [shop, setShop] = useState<ShopItemsResponse | null>(null);
  const [selectedBotId, setSelectedBotId] = useState<string>(BOTS_CATALOG.socialBots[0]!.botId);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadShop = useCallback(async () => {
    if (!authToken || simulatedOffline) return;
    try {
      const res = await apiClient.getShopItems(authToken, false);
      setShop(res);
    } catch {
      setFeedback('Erro ao carregar catálogo da loja.');
    }
  }, [authToken, simulatedOffline]);

  useEffect(() => {
    void loadShop();
  }, [loadShop]);

  const handleBuy = async (itemId: string) => {
    setBusyId(itemId);
    setFeedback(null);
    try {
      await purchaseShopItem(
        itemId,
        1,
        itemId === 'xp_boost_15_gift' ? selectedBotId : undefined,
      );
      setFeedback('Aquisição concluída com Sementes (SMT)!');
      await loadShop();
      await refreshAll();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Não foi possível concluir a compra.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScreenShell
      title="Loja de Sementes (SMT)"
      subtitle={`Moeda virtual 100% fictícia • Saldo atual: ${user?.gemsSmt ?? shop?.gemsSmt ?? 0} SMT`}
      showBack
    >
      <MascotJandaia
        expression="happy"
        speechTitle="Use suas Sementes com estratégia"
        speechText="Recargas de corações são gratuitas nas 3 primeiras sessões. Congelamentos de Ofensiva protegem dias sem estudo (estoque máx. 2)."
      />

      {feedback ? (
        <View style={[styles.msgBox, { backgroundColor: palette.infoSoft }]}>
          <Text style={[styles.msgText, { color: palette.info }]}>{feedback}</Text>
        </View>
      ) : null}

      {shop && (
        <View style={styles.list}>
          {shop.items.map((item) => {
            const canAfford = (user?.gemsSmt ?? shop.gemsSmt) >= item.effectivePriceSmt;
            const disabled = busyId !== null || !item.available || !canAfford;

            return (
              <View
                key={item.itemId}
                style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <View style={styles.topRow}>
                  <Text style={[styles.itemName, { color: palette.text }]}>{item.name}</Text>
                  <View style={[styles.pricePill, { backgroundColor: palette.goldSoft }]}>
                    <Text style={[styles.priceText, { color: palette.gold }]}>
                      {item.effectivePriceSmt === 0 ? 'Grátis' : `${item.effectivePriceSmt} SMT`}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.itemDesc, { color: palette.textSecondary }]}>
                  {item.description}
                </Text>

                {item.itemId === 'xp_boost_15_gift' && (
                  <View style={styles.botRow}>
                    {BOTS_CATALOG.socialBots.slice(0, 3).map((b) => {
                      const active = selectedBotId === b.botId;
                      return (
                        <Pressable
                          key={b.botId}
                          onPress={() => setSelectedBotId(b.botId)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: active }}
                          accessibilityLabel={`Selecionar parceiro ${b.displayName}`}
                          style={[
                            styles.botChip,
                            {
                              backgroundColor: active ? palette.info : palette.surfaceMuted,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? palette.infoContrast : palette.text,
                              fontSize: 11,
                              fontWeight: '700',
                            }}
                          >
                            {b.displayName.split(' ')[0]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                <Pressable
                  disabled={disabled}
                  onPress={() => handleBuy(item.itemId)}
                  accessibilityRole="button"
                  accessibilityLabel={`Adquirir ${item.name} por ${item.effectivePriceSmt} SMT`}
                  style={[
                    styles.buyBtn,
                    { backgroundColor: disabled ? palette.surfaceMuted : palette.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.buyBtnText,
                      { color: disabled ? palette.textMuted : palette.primaryContrast },
                    ]}
                  >
                    {!item.available
                      ? 'Indisponível no momento'
                      : !canAfford
                        ? 'SMT insuficiente'
                        : busyId === item.itemId
                          ? 'Processando...'
                          : 'Adquirir'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  msgBox: { borderRadius: 10, padding: 10 },
  msgText: { fontSize: 13, fontWeight: '700' },
  list: { gap: 10 },
  card: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 8 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  itemName: { flex: 1, fontSize: 15, fontWeight: '800' },
  pricePill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  priceText: { fontSize: 12, fontWeight: '800' },
  itemDesc: { fontSize: 13, lineHeight: 18 },
  botRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  botChip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  buyBtn: { borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  buyBtnText: { fontSize: 14, fontWeight: '800' },
});
