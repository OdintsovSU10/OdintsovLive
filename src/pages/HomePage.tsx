import Logo from '../components/Logo'
import { Briefcase, CreditCard } from 'lucide-react'
import { HomeCard } from './home/HomeCard'
import WeatherWidget from '../components/WeatherWidget'
import { BitcoinTicker } from './home/BitcoinTicker'
import { BotFeedCard } from './home/BotFeedCard'
import { CarSummaryCard } from './home/CarSummaryCard'
import { ExpensesCard } from './home/ExpensesCard'
import { HomeClock } from './home/HomeClock'
import { LifeWeeksCard } from './home/LifeWeeksCard'
import { RentCard } from './home/RentCard'
import { SalaryCard } from './home/SalaryCard'
import { useSalarySummary } from './home/useSalarySummary'
import { WorkDaysCard } from './home/WorkDaysCard'
import './HomePage.css'

interface Props {
  userId: string
}

export default function HomePage({ userId }: Props) {
  const salary = useSalarySummary(userId)

  return (
    <div className="home-page">
      <div className="home-content">
        <div className="home-top">
          <Logo size={80} />
          <BitcoinTicker />
        </div>
        <HomeClock />

        <WeatherWidget />

        <div className="home-grid">
          <ExpensesCard userId={userId} />
          <HomeCard Icon={Briefcase} title="Подотчёт" to="/accountable">Выдачи, расходы и остатки по валютам</HomeCard>
          <HomeCard Icon={CreditCard} title="Оплаты" to="/payments">Подписки, карты и комиссии</HomeCard>
          <WorkDaysCard summary={salary} />
          <SalaryCard summary={salary} />
          <LifeWeeksCard />
          <RentCard userId={userId} />
          <CarSummaryCard />
          <BotFeedCard userId={userId} />
        </div>
      </div>
    </div>
  )
}
