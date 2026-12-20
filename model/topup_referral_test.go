package model

import (
	"os"
	"sync"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/schema"
)

func TestCreditTopUpQuotaAwardsConfiguredReferralPercentage(t *testing.T) {
	for _, dialect := range []struct{ name, env string }{
		{"sqlite", ""},
		{"mysql", "TEST_MYSQL_DSN"},
		{"postgres", "TEST_POSTGRES_DSN"},
	} {
		t.Run(dialect.name, func(t *testing.T) {
			var dialector gorm.Dialector
			switch dialect.name {
			case "sqlite":
				dialector = sqlite.Open(":memory:")
			case "mysql":
				dsn := os.Getenv(dialect.env)
				if dsn == "" {
					t.Skip("set " + dialect.env + " to run this database")
				}
				dialector = mysql.Open(dsn)
			case "postgres":
				dsn := os.Getenv(dialect.env)
				if dsn == "" {
					t.Skip("set " + dialect.env + " to run this database")
				}
				dialector = postgres.Open(dsn)
			}

			db, err := gorm.Open(dialector, &gorm.Config{NamingStrategy: schema.NamingStrategy{TablePrefix: "referral_test_"}})
			require.NoError(t, err)
			sqlDB, err := db.DB()
			require.NoError(t, err)
			if dialect.name == "sqlite" {
				sqlDB.SetMaxOpenConns(1)
			}

			previousDB, previousLogDB, previousPercentage := DB, LOG_DB, common.InvitationRewardPercentage
			previousType, previousLogType := common.MainDatabaseType(), common.LogDatabaseType()
			paymentSetting := operation_setting.GetPaymentSetting()
			previousConfirmed, previousTermsVersion := paymentSetting.ComplianceConfirmed, paymentSetting.ComplianceTermsVersion
			DB, LOG_DB = db, db
			common.SetDatabaseTypes(common.DatabaseType(dialect.name), common.DatabaseType(dialect.name))
			initCol()
			common.InvitationRewardPercentage = 12.5
			paymentSetting.ComplianceConfirmed = true
			paymentSetting.ComplianceTermsVersion = operation_setting.CurrentComplianceTermsVersion
			tables := []any{&User{}, &Log{}, &TopUp{}, &Redemption{}}
			t.Cleanup(func() {
				assert.NoError(t, db.Migrator().DropTable(tables...))
				DB, LOG_DB = previousDB, previousLogDB
				common.SetDatabaseTypes(previousType, previousLogType)
				initCol()
				common.InvitationRewardPercentage = previousPercentage
				paymentSetting.ComplianceConfirmed = previousConfirmed
				paymentSetting.ComplianceTermsVersion = previousTermsVersion
				require.NoError(t, sqlDB.Close())
			})
			require.NoError(t, db.AutoMigrate(tables...))
			versionQuery := "SELECT version()"
			if dialect.name == "sqlite" {
				versionQuery = "SELECT sqlite_version()"
			}
			var version string
			require.NoError(t, db.Raw(versionQuery).Scan(&version).Error)
			t.Logf("database version: %s", version)

			t.Run("referral wallet", testReferralWallet)

			inviter := User{Username: "referral-inviter", AffCode: "referral-inviter", AffQuota: 20, AffHistoryQuota: 40}
			require.NoError(t, db.Create(&inviter).Error)
			invitee := User{Username: "referral-invitee", AffCode: "referral-invitee", InviterId: inviter.Id}
			require.NoError(t, db.Create(&invitee).Error)

			require.NoError(t, db.Transaction(func(tx *gorm.DB) error {
				return creditTopUpQuota(tx, invitee.Id, 1001, nil)
			}))

			var got User
			require.NoError(t, db.First(&got, inviter.Id).Error)
			assert.Equal(t, 145, got.AffQuota)
			assert.Equal(t, 165, got.AffHistoryQuota)

			inviteeWithoutCompliance := User{Username: "referral-no-compliance", AffCode: "referral-no-compliance", InviterId: inviter.Id}
			require.NoError(t, db.Create(&inviteeWithoutCompliance).Error)
			paymentSetting.ComplianceConfirmed = false
			require.NoError(t, db.Transaction(func(tx *gorm.DB) error {
				return creditTopUpQuota(tx, inviteeWithoutCompliance.Id, 1001, nil)
			}))
			require.NoError(t, db.First(&got, inviter.Id).Error)
			assert.Equal(t, 145, got.AffQuota)
			assert.Equal(t, 165, got.AffHistoryQuota)

			paymentSetting.ComplianceConfirmed = true
			require.NoError(t, db.Model(&User{}).Where("id = ?", inviter.Id).Updates(map[string]any{
				"aff_quota":   common.MaxQuota - 10,
				"aff_history": 100,
			}).Error)
			inviteeNearLimit := User{Username: "referral-near-limit", AffCode: "referral-near-limit", InviterId: inviter.Id}
			require.NoError(t, db.Create(&inviteeNearLimit).Error)
			require.NoError(t, db.Transaction(func(tx *gorm.DB) error {
				return creditTopUpQuota(tx, inviteeNearLimit.Id, 1001, nil)
			}))
			require.NoError(t, db.First(&got, inviter.Id).Error)
			assert.Equal(t, common.MaxQuota-10, got.AffQuota)
			assert.Equal(t, 100, got.AffHistoryQuota)
		})
	}
}

func testReferralWallet(t *testing.T) {
	previousPercentage := common.InvitationRewardPercentage
	common.InvitationRewardPercentage = 5
	t.Cleanup(func() { common.InvitationRewardPercentage = previousPercentage })
	inviter := User{Username: "wallet-owner", AffCode: "aB8d", Quota: 1000, AuthVersion: 1, AffCount: 19}
	require.NoError(t, DB.Create(&inviter).Error)
	invitee := User{Username: "wallet-invitee", AffCode: "recv", InviterId: inviter.Id}
	require.NoError(t, DB.Create(&invitee).Error)
	code := Redemption{Key: "10000000000000000000000000000001", Status: common.RedemptionCodeStatusEnabled, Quota: 2500000}
	require.NoError(t, code.Insert())
	_, err := Redeem(code.Key, invitee.Id)
	require.NoError(t, err)
	profile, err := GetSelfUserById(inviter.Id)
	require.NoError(t, err)
	assert.Equal(t, 1, profile.AffCount)
	assert.Equal(t, 125000, profile.AffQuota)
	order := TopUp{UserId: invitee.Id, TradeNo: "referral-test", Amount: 10, Money: 10, PaymentProvider: PaymentProviderEpay, Status: common.TopUpStatusPending}
	require.NoError(t, order.Insert())
	for _, replay := range []bool{false, true} {
		done, err := RechargeEpay(order.TradeNo, "alipay", "127.0.0.1")
		require.NoError(t, err)
		assert.Equal(t, replay, done)
	}
	profile, err = GetSelfUserById(inviter.Id)
	require.NoError(t, err)
	assert.Equal(t, 1, profile.AffCount)
	assert.Equal(t, 375000, profile.AffQuota)
	assert.Equal(t, 375000, profile.AffHistoryQuota)

	useUserCacheMiniRedis(t)
	require.NoError(t, populateUserCache(inviter))
	require.NoError(t, cacheDecrUserQuota(inviter.Id, 100))
	for _, invalid := range []int{0, -1, 375001, common.MaxWalletQuota + 1} {
		require.Error(t, inviter.TransferAffQuotaToQuota(invalid))
	}
	require.NoError(t, inviter.TransferAffQuotaToQuota(125000))
	// Both requests see the same remaining rebate. Only one may spend it.
	var wg sync.WaitGroup
	var results [2]error
	for i := range results {
		wg.Go(func() {
			user := User{Id: inviter.Id}
			results[i] = user.TransferAffQuotaToQuota(250000)
		})
	}
	wg.Wait()
	require.NotEqual(t, results[0] == nil, results[1] == nil, "expected one successful transfer: %v", results)
	profile, err = GetSelfUserById(inviter.Id)
	require.NoError(t, err)
	assert.Equal(t, 376000, profile.Quota)
	assert.Zero(t, profile.AffQuota)
	assert.Equal(t, 375000, profile.AffHistoryQuota)
	cached, err := cacheGetUserBase(inviter.Id)
	require.NoError(t, err)
	assert.Equal(t, 375900, cached.Quota, "outstanding reservations must be preserved")

	require.NoError(t, DB.Model(&inviter).Updates(map[string]any{"quota": common.MaxWalletQuota - 1, "aff_quota": 2}).Error)
	require.ErrorIs(t, inviter.TransferAffQuotaToQuota(2), ErrWalletQuotaLimitExceeded)
	require.NoError(t, inviter.TransferAffQuotaToQuota(1))
	profile, err = GetSelfUserById(inviter.Id)
	require.NoError(t, err)
	assert.Equal(t, common.MaxWalletQuota, profile.Quota)
	assert.Equal(t, 1, profile.AffQuota)
}
